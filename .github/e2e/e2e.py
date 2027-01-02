#!/usr/bin/env python3
"""Test appki na prawdziwym Androidzie (emulator w GitHub Actions). Dane: seed.json, w całości wymyślone.
Nic tu nie przerywa przebiegu: każdy krok dopisuje wynik, a całość trafia do out/raport.md, out/logcat.txt i zrzutów."""
import datetime as dt, json, os, re, sqlite3, subprocess, sys, time, traceback

PKG = 'com.sokki.sapp2'
OUT = 'out'
HERE = os.path.dirname(os.path.abspath(__file__))
os.makedirs(OUT, exist_ok=True)
rows, shots = [], 0


def adb(*a, t=60, ok=True):
    try:
        r = subprocess.run(['adb', *a], capture_output=True, timeout=t)
        return (r.stdout + (b'' if r.returncode == 0 and ok else r.stderr)).decode('utf8', 'replace')
    except subprocess.TimeoutExpired:
        return '(przekroczony czas)'


def sh(cmd, t=60):
    return adb('shell', cmd, t=t)


def note(state, name, info=''):
    rows.append((state, name, str(info).strip().replace('\n', ' ')[:400]))
    print(f'[{state}] {name} {rows[-1][2]}', flush=True)


def shot(name):
    global shots
    shots += 1
    with open(f'{OUT}/{shots:03d}-{name}.png', 'wb') as f:
        subprocess.run(['adb', 'exec-out', 'screencap', '-p'], stdout=f, timeout=40)


d = None


def ui():
    global d
    if d is None:
        import uiautomator2 as u2
        d = u2.connect()
        d.settings['wait_timeout'] = 6
        d.jsonrpc.setConfigurator({'waitForIdleTimeout': 200, 'waitForSelectorTimeout': 0})
    return d


def texts():
    x = ''
    for _ in range(3):
        try:
            x = ui().dump_hierarchy()
            break
        except Exception as e:  # serwer testowy bywa zabity razem z appką
            x = ''
            time.sleep(1)
    out = []
    for m in re.finditer(r'(?:text|content-desc)="([^"]+)"', x):
        out.append(m.group(1))
    return out


BAD = re.compile(r'\bNaN\b|undefined|Invalid Date|\[object|Infinity|Coś się wywaliło|Nie udało się pokazać|Something broke')


def check(name):
    t = texts()
    bad = [x for x in t if BAD.search(x)]
    shot(name)
    if not pid():
        note('BŁĄD', name, 'appka nie działa (brak procesu)')
    elif bad:
        note('BŁĄD', name, ' | '.join(bad[:5]))
    elif len(t) < 3:
        note('UWAGA', name, f'prawie pusty ekran: {t}')
    else:
        note('OK', name, f'{len(t)} tekstów')
    return t


def pid():
    return sh(f'pidof {PKG}').strip()


def top():
    m = re.search(r'topResumedActivity=.*?(\S+/\S+)', sh('dumpsys activity activities'))
    return m.group(1) if m else ''


def link(path, wait=2.5):
    sh(f"am start -a android.intent.action.VIEW -d 'sapp2://{path}' {PKG}")
    time.sleep(wait)


def start(wait=6):
    o = sh(f'am start -W -n {PKG}/.MainActivity')
    time.sleep(wait)
    m = re.search(r'TotalTime: (\d+)', o)
    return int(m.group(1)) if m else None


def tap(text, exact=True):
    el = ui()(text=text) if exact else ui()(textContains=text)
    if not el.exists:
        el = ui()(description=text) if exact else ui()(descriptionContains=text)
    if not el.exists:
        return False
    el.click()
    time.sleep(1.2)
    return True


ONLY = [x for x in os.environ.get('E2E_ONLY', '').split(',') if x]  # krótki przebieg: tylko wybrane kroki
DB = f'/data/data/{PKG}/databases/RKStorage'


def db_pull(name='rk.db'):
    for s in ('', '-wal', '-shm', '-journal'):
        if os.path.exists(name + s):
            os.remove(name + s)
        adb('pull', DB + s, name + s)
    return sqlite3.connect(name)


def read(key):
    """Stan magazynu z dysku telefonu (bez kawałków: dane testowe są małe)."""
    c = db_pull('rk-read.db')
    try:
        r = c.execute('select value from catalystLocalStorage where key=?', (key,)).fetchone()
        return json.loads(r[0])['state'] if r else None
    finally:
        c.close()


def seed(extra=None):
    """Dane testowe przesunięte tak, jakby „dziś” było dniem ich powstania (2026-12-30)."""
    raw = open(f'{HERE}/seed.json', encoding='utf8').read()
    today = dt.date.fromisoformat(sh('date +%F').strip())
    gap = (today - dt.date(2026, 12, 30)).days

    def move(m):
        try:
            return (dt.date.fromisoformat(m.group(0)) + dt.timedelta(days=gap)).isoformat()
        except ValueError:
            return m.group(0)
    data = json.loads(re.sub(r'(?<!\d)20\d\d-\d\d-\d\d', move, raw))
    if extra:
        extra(data, today)
    sh(f'am force-stop {PKG}')
    c = db_pull()
    c.execute('create table if not exists catalystLocalStorage (key TEXT NOT NULL PRIMARY KEY, value TEXT NOT NULL, UNIQUE(key) ON CONFLICT REPLACE)')
    for k, v in data.items():
        c.execute('insert or replace into catalystLocalStorage values (?,?)', (k, json.dumps(v, ensure_ascii=False)))
    c.commit()
    c.execute('pragma wal_checkpoint(truncate)')
    c.close()
    own = sh(f'stat -c %u:%g /data/data/{PKG}').strip()
    sh(f'mkdir -p /data/data/{PKG}/databases; rm -f {DB}*')
    adb('push', 'rk.db', DB)
    sh(f'chown -R {own} /data/data/{PKG}/databases; chmod 660 {DB}; restorecon -R /data/data/{PKG}/databases')


def step(f):
    try:
        f()
    except Exception as e:
        note('BŁĄD TESTU', f.__name__, f'{type(e).__name__}: {e}')
        traceback.print_exc()


def crashes(since):
    """Awarie procesu i błędy JS z logu od podanej chwili."""
    log = adb('logcat', '-d', '-v', 'time', '-T', since, t=60)
    hits = [l for l in log.splitlines() if re.search(r'FATAL EXCEPTION|ANR in|Fatal signal|Invariant Violation|E/ReactNativeJS', l)]
    return hits


def mark():
    return sh("date '+%m-%d %H:%M:%S.000'").strip()


# ── kroki ────────────────────────────────────────────────────────────────────
def install():
    apk = sys.argv[1]
    o = adb('install', '-r', '-g', apk, t=300, ok=False)
    note('OK' if 'Success' in o else 'BŁĄD', 'instalacja', o[-200:])
    # Zgoda „Alarmy i przypomnienia”, jak po przejściu przewodnika; bez niej Android może opóźnić przypomnienie o kilka minut.
    sh(f'appops set {PKG} SCHEDULE_EXACT_ALARM allow')
    first = start(15)
    shot('pierwszy-start')
    note('OK' if pid() else 'BŁĄD', 'pierwsze uruchomienie bez danych', f'{first} ms')


def with_data():
    def reminder(data, today):
        at = dt.datetime.strptime(sh("date '+%F %H:%M'").strip(), '%Y-%m-%d %H:%M') + dt.timedelta(minutes=4 if ONLY else 14)
        data['calendar-store-v1']['state']['tasks'].insert(0, dict(
            id='e2e-task', title='Zadanie z emulatora', status='pending', priority='medium', tags=[], createdAt=f'{today}T00:00:00.000Z',
            updatedAt=f'{today}T00:00:00.000Z', deadline=at.strftime('%FT%H:%M')))
        with_data.at = at
    seed(reminder)
    sh(f'cmd notification allow_listener {PKG}/{PKG}.Sapp2NotificationListener')
    sh(f'appops set {PKG} SCHEDULE_EXACT_ALARM allow')
    times = []
    for i in range(3):
        sh(f'am force-stop {PKG}')
        time.sleep(1)
        times.append(start(9 if i == 0 else 5))
    note('OK', 'zimny start z danymi', f'{times} ms')
    t = check('dashboard')
    note('OK' if any('Internet' in x for x in t) else 'UWAGA', 'dane widać na Dashboardzie')


SCREENS = ['daily', 'finances', 'tasks', 'notes', 'note?id=a', 'search', 'settings', 'subscriptions', 'subscriptions?year=1', 'vehicles', 'work',
           'replacements', 'weather', 'bank-review', 'bank-history', 'bank-templates', 'expense-table', 'guide', 'notify-test', 'health-debug']


def crawl():
    for p in SCREENS:
        since = mark()
        link(p, 3)
        check('ekran-' + re.sub(r'\W+', '-', p))
        bad = crashes(since)
        if bad:
            note('BŁĄD', f'log po {p}', ' || '.join(bad[:3]))
    sh('input keyevent BACK')


def scroll_tabs():
    for p in ['', 'daily', 'finances', 'tasks']:
        link(p or '', 2)
        for i in range(3):
            sh('input swipe 540 1700 540 500 250')
            time.sleep(0.8)
        check(f'przewiniete-{p or "dashboard"}')


def back_pinned_note():
    """Zgłoszenie usera: Daily → notatka → wszystkie notatki → inna → przypnij → wstecz ma dać od razu Daily."""
    sh(f'am force-stop {PKG}')
    start(6)
    link('daily', 2)
    tap('notatka')  # kafelek ciekawostek przełączony na przypiętą notatkę
    time.sleep(1)
    for _ in range(5):
        if ui()(textContains='alfa').exists or ui()(descriptionContains='Notat').exists:
            break
        sh('input swipe 540 1500 540 900 250')
        time.sleep(0.8)
    if not tap('Notatka alfa', False):
        return note('UWAGA', 'cofanie z notatek', 'nie znalazłem kafelka notatki na Daily')
    shot('notatka-alfa')
    if not (tap('Wszystkie notatki') or tap('Wszystkie') or tap('Notatki')):
        return note('UWAGA', 'cofanie z notatek', f'brak przycisku do listy: {texts()[:25]}')
    shot('lista-notatek')
    if not tap('Notatka beta', False):
        return note('UWAGA', 'cofanie z notatek', 'brak drugiej notatki na liście')
    done = tap('Przypnij', False)
    shot('notatka-beta-przypieta')
    sh('input keyevent BACK')
    time.sleep(1.5)
    t = check('po-wstecz')
    on_daily = not any('Szukaj w notatkach' in x for x in t) and any('beta' in x for x in t)
    note('OK' if done and on_daily else 'BŁĄD', 'cofanie z notatek: jedno wstecz = Daily', f'przypięto={done} {t[:12]}')


def skins():
    """Motywy dodatkowe: wybór leży w pliku, tło to obrazek pod przezroczystymi ekranami."""
    f = f'/data/data/{PKG}/files/theme-pref.txt'
    for skin, screens in {'galaxy': ['', 'daily', 'settings', 'work', 'notes'], 'candy': ['', 'daily', 'finances'], 'kitty': ['', 'finances', 'vehicles'], 'clouds': ['', 'daily', 'tasks'],
                          'candy-dark': ['', 'finances'], 'kitty-dark': ['', 'settings'], 'clouds-light': ['', 'finances']}.items():
        sh(f'am force-stop {PKG}')
        sh(f"echo -n {skin} > {f}; chown $(stat -c %u:%g /data/data/{PKG}/files) {f}; chmod 600 {f}; restorecon {f}")
        start(6)
        for p in screens:
            link(p, 2)
            check(f'{skin}-{p or "dashboard"}')
    sh(f'am force-stop {PKG}')
    sh(f'rm {f}')


def intro():
    """Animacje startu: nagranie zimnego startu dla każdej; po chwili nakładka ma zniknąć i ekran działać."""
    f = f'/data/data/{PKG}/files/theme-pref.txt'
    for pref, skin in (('stars', ''), ('warp', ''), ('pixel', ''), ('theme', 'candy'), ('none', '')):
        seed(lambda data, today: data.update({'anim-v1': dict(state=dict(mode='on', rest=True, intro=pref), version=0)}))
        sh(f"echo -n {skin} > {f}; chown $(stat -c %u:%g /data/data/{PKG}/files) {f}; chmod 600 {f}; restorecon {f}" if skin else f'rm -f {f}')
        rec = subprocess.Popen(['adb', 'shell', 'screenrecord --time-limit 9 --size 540x1200 /sdcard/i.mp4'])
        time.sleep(1)
        start(6)
        rec.wait(timeout=40)
        adb('pull', '/sdcard/i.mp4', f'{OUT}/start-{pref}.mp4')
        t = check(f'start-{pref}')
        note('OK' if any('Internet' in x for x in t) else 'BŁĄD', f'start „{pref}” odsłania appkę')
    sh(f'rm -f {f}')


def post(tag, title, text):
    # Jako „shell”: adb po `adb root` jest rootem, a paczka „root” nie istnieje i Android odrzuca powiadomienie.
    sh(f"su shell cmd notification post -S bigtext -t '{title}' {tag} '{text}'")


def bank():
    """Powiadomienie z banku przy zamkniętej i przy otwartej appce; przychodzi od „Shell”, więc idzie ścieżką nieznanego pakietu."""
    sh('input keyevent HOME')
    sh(f'am kill {PKG}')
    time.sleep(2)
    day = sh("date '+%d-%m-%Y'").strip()
    hm = sh("date '+%H:%M:%S'").strip()
    post('b1', 'Pekao', f'Zapłacono kwotę 23,45 PLN karta *1111 dnia {day} godz. {hm} w ZIELENIAK OGRODOWA. Bank Pekao S.A.')
    time.sleep(3)
    kept = sh(f'cat /data/data/{PKG}/files/bank_notifications.json')
    note('OK' if '23,45' in kept else 'BŁĄD', 'bank: nasłuch łapie przy zamkniętej appce', kept[:160])
    start(8)
    post('b2', 'Pekao', f'Zapłacono kwotę 8,99 PLN karta *1111 dnia {day} godz. {hm} w KSIEGARNIA NOVA. Bank Pekao S.A.')
    time.sleep(2)
    sh('input keyevent HOME')
    time.sleep(1)
    start(5)
    link('bank-review', 3)
    t = ' '.join(check('bank-do-sprawdzenia'))
    st = read('bank-queue-v1') or {}
    exp = (read('expenses-store-v1') or {}).get('expenses', [])
    have = {round(x['amount'], 2) for x in st.get('pending', [])} | {round(x['amount'], 2) for x in exp if x.get('source', '').startswith('bank')}
    note('OK' if {23.45, 8.99} <= have else 'BŁĄD', 'bank: obie płatności w appce', f'czeka {len(st.get("pending", []))}')


def diag(name):
    """Wszystko, co wiadomo o powiadomieniach appki: alarmy, prace, kanały, baza notifee, dziennik pracy w tle."""
    out = [sh('date')]
    lines = sh('dumpsys alarm').split('\n')
    out += [' '.join(x.strip() for x in lines[i:i + 5]) for i, l in enumerate(lines) if PKG in l and 'origWhen' in l]
    out += re.findall(r'JOB #[^\n]*|Minimum latency[^\n]*|Required constraints[^\n]*', sh(f'dumpsys jobscheduler {PKG}'))
    note_dump = sh('dumpsys notification --noredact')
    out += [l.strip()[:400] for l in note_dump.split('\n') if PKG in l][:60]
    out.append(sh(f'appops get {PKG}'))
    out.append(sh(f'ls -la /data/data/{PKG}/databases'))
    for s in ('', '-wal', '-shm'):
        adb('pull', f'/data/data/{PKG}/databases/notifee_core_database{s}', f'nf.db{s}', ok=False)
    try:
        c = sqlite3.connect('nf.db')
        for (tab,) in c.execute("select name from sqlite_master where type='table'").fetchall():
            for r in c.execute(f'select * from {tab}').fetchall():
                out.append(tab + ' ' + ' | '.join(x[:600].decode('utf8', 'replace') if isinstance(x, bytes) else str(x)[:200] for x in r))
        c.close()
        c = db_pull('rk-diag.db')
        for k, v in c.execute("select key, value from catalystLocalStorage where key like 'bg-activity%' or key like 'error-log%' or key like '%signed-out%' or key like '%inbox%' or key like '%notif%'").fetchall():
            out.append(f'{k}: {v[-6000:]}')
        c.close()
    except Exception as e:
        out.append(f'baza: {e}')
    open(f'{OUT}/powiadomienia-{name}.txt', 'w').write('\n'.join(out))


def reminder():
    """Przypomnienie o zadaniu przy zabitej appce i przycisk „Zrobione” w pasku."""
    at = with_data.at
    now = dt.datetime.strptime(sh("date '+%F %H:%M:%S'").strip(), '%Y-%m-%d %H:%M:%S')
    start(5)
    sh('input keyevent HOME')
    time.sleep(3)
    sh(f'am kill {PKG}')
    left = (at - now).total_seconds()
    when = int(at.timestamp() - dt.datetime.strptime(sh("date '+%F %H:%M:%S'").strip(), '%Y-%m-%d %H:%M:%S').timestamp() + int(sh('date +%s').strip()))
    plan = [l.strip() for l in sh('dumpsys alarm').split('\n') if PKG in l and 'origWhen' in l]
    jobs = len(re.findall(r'JOB #', sh(f'dumpsys jobscheduler {PKG}')))
    mine = [l for l in plan if str(when // 60 * 60) + '000' in l]
    note('OK' if mine else 'BŁĄD', 'przypomnienie zaplanowane w systemie', f'za {left:.0f} s; alarmów {len(plan)}, prac {jobs}')
    diag('przed')
    if left < -60:
        return note('UWAGA', 'przypomnienie', 'pora minęła przed tym krokiem')
    time.sleep(max(0, left) + 20)
    dump = sh('dumpsys notification --noredact')
    got = 'Zadanie z emulatora' in dump
    note('OK' if got else 'BŁĄD', 'przypomnienie przyszło przy zabitej appce')
    if not got:
        diag('po')
        return
    sh('cmd statusbar expand-notifications')
    time.sleep(2)
    shot('pasek-powiadomien')
    if not tap('Zrobione'):
        el = ui()(textContains='Zadanie z emulatora')
        if el.exists:
            el.swipe('down', steps=20)
            time.sleep(1.5)
        if not tap('Zrobione'):
            sh('cmd statusbar collapse')
            return note('UWAGA', 'przycisk „Zrobione”', f'nie widać go w pasku: {texts()[:20]}')
    time.sleep(8)
    sh('cmd statusbar collapse')
    st = read('calendar-store-v1')
    task = next((x for x in st['tasks'] if x['id'] == 'e2e-task'), {})
    note('OK' if task.get('status') == 'done' else 'BŁĄD', '„Zrobione” z paska przy zabitej appce', task.get('status'))


def background():
    """Odświeżanie w tle (WorkManager przez JobScheduler) na żądanie, przy schowanej appce."""
    jobs = re.findall(r'JOB #\S+?/(\d+):.*?' + re.escape(PKG), sh('dumpsys jobscheduler'))
    note('OK' if jobs else 'UWAGA', 'zadania w tle', f'{len(jobs)} w kolejce')
    since = mark()
    for j in jobs[:4]:
        sh(f'cmd jobscheduler run -f {PKG} {j}')
        time.sleep(6)
    bad = crashes(since)
    note('BŁĄD' if bad else 'OK', 'praca w tle bez awarii', ' || '.join(bad[:3]))


def alive():
    """System ubija appkę w tle, user wraca; obrót, ciemny/jasny motyw systemu, duża czcionka."""
    start(4)
    link('subscriptions', 2)
    sh('input keyevent HOME')
    time.sleep(1)
    sh(f'am kill {PKG}')
    time.sleep(1)
    start(6)
    check('po-zabiciu-w-tle')
    sh('settings put system font_scale 1.3')
    time.sleep(8)  # appka startuje od nowa
    for p in ('', 'daily', 'finances'):
        link(p, 2.5)
        check(f'duza-czcionka-{p or "dashboard"}')
    sh(f'am force-stop {PKG}')
    start(6)
    check('duza-czcionka-po-starcie')
    sh('settings put system font_scale 1.0')
    time.sleep(8)
    check('po-zmianie-czcionki')


def signout_memory():
    mem = re.search(r'TOTAL PSS:\s+(\d+)', sh(f'dumpsys meminfo {PKG}'))
    note('OK', 'pamięć po przejściu ekranów', f'{int(mem.group(1)) // 1024 if mem else "?"} MB')
    gfx = sh(f'dumpsys gfxinfo {PKG}')
    j = re.search(r'Janky frames: (\d+ \([\d.]+%\))', gfx)
    note('OK', 'klatki poza czasem (emulator bez karty graficznej)', j.group(1) if j else '?')


def monkey():
    for s in (11, 23, 42):
        since = mark()
        start(3)
        o = sh(f'monkey -p {PKG} -s {s} --pct-syskeys 0 --pct-appswitch 2 --throttle 120 --ignore-timeouts -v 1500', t=420)
        bad = crashes(since)
        shot(f'malpa-{s}')
        note('BŁĄD' if bad or 'CRASH' in o else 'OK', f'losowe stukanie {s}', ' || '.join(bad[:4]) or o.strip().splitlines()[-1])


adb('root')
time.sleep(4)
adb('wait-for-device')
adb('logcat', '-G', '16M')
adb('logcat', '-c')
for k in ('window_animation_scale', 'transition_animation_scale'):
    sh(f'settings put global {k} 0')
# Strefa przez AlarmManager: samo `setprop` zmienia tylko powłokę, a appka zostaje w UTC (przypomnienie „spóźniało się” o godzinę).
sh('settings put global auto_time_zone 0; cmd alarm set-timezone Europe/Warsaw')
sh('locale; svc power stayon true; wm dismiss-keyguard')
for f in (install, with_data, crawl, scroll_tabs, skins, back_pinned_note, bank, reminder, background, alive, signout_memory, intro, monkey):
    if ONLY and f.__name__ not in ('install', 'with_data', *ONLY):
        continue
    step(f)

# Dziennik błędów samej appki.
step(lambda: open(f'{OUT}/dziennik-bledow.json', 'w').write(json.dumps(
    [r for r in db_pull('rk-log.db').execute("select key, value from catalystLocalStorage where key like '%error%' or key like '%bledy%'")], ensure_ascii=False, indent=1)))
log = adb('logcat', '-d', '-v', 'time', t=120)
open(f'{OUT}/logcat.txt', 'w').write(log)
fatal = [l for l in log.splitlines() if re.search(r'FATAL EXCEPTION|ANR in|Fatal signal', l)]
note('BŁĄD' if fatal else 'OK', 'awarie w całym przebiegu', ' || '.join(fatal[:5]))
js = {}
for l in log.splitlines():
    if 'E/ReactNativeJS' in l or 'W/ReactNativeJS' in l:
        k = re.sub(r'^.*?ReactNativeJS\(\s*\d+\): ', '', l)[:220]
        js[k] = js.get(k, 0) + 1
md = ['| | Krok | Szczegóły |', '|---|---|---|'] + [f'| {a} | {b} | {c.replace("|", "/")} |' for a, b, c in rows]
md += ['', '### Błędy i ostrzeżenia JS', *[f'- {n}× `{k}`' for k, n in sorted(js.items(), key=lambda x: -x[1])[:40]]]
open(f'{OUT}/raport.md', 'w').write('\n'.join(md))
if os.environ.get('GITHUB_STEP_SUMMARY'):
    open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write('\n'.join(md))
sys.exit(1 if any(r[0] == 'BŁĄD' for r in rows) else 0)
