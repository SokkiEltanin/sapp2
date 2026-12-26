// Widget pulpitu Androida "Pogoda" (2026-11-13, user: "chodziło mi o pogodę na
// ekran główny"). Ten sam wzorzec co plugins/withTasksWidget.js: natywny Kotlin
// wpięty config-pluginem, bez zewnętrznej biblioteki widgetów. Wygląd (tło,
// przezroczystość, wielkość tekstu) WSPÓLNY z widgetem Zadań — te same
// SharedPreferences "TasksWidgetPrefs", ustawiane w Ustawieniach → Widget.
//
// Dane: JS (services/widgetSync.ts's syncWeatherWidget) zapisuje snapshot
// utils/widgetWeather.ts do filesDir/widget_weather.json przy każdym pobraniu
// pogody w appce. Gdy appka zamknięta, provider SAM odświeża co ~30 min
// (updatePeriodMillis, goAsync + wątek, Open-Meteo bez klucza) i zapisuje ten sam
// format — Kotlin ma port weatherCodeInfo/rainSummary. Tap → sapp2://weather →
// app/weather.tsx → Dashboard z otwartym WeatherSheet.
// Ikony: od 2026-11-24 pixel art (user: "widget pogody w stylu pixel art") — te same rysunki co
// w appce (src/data/pixelWeather.json, components/weather/PixelWeatherIcon.tsx), generowane tu
// jako wielokolorowe vector drawable (bez barwienia setColorFilter). Nazwy drawable bez zmian.
const { withAndroidManifest, withDangerousMod, withMainApplication, AndroidConfig } = require('@expo/config-plugins');
const { mergeContents } = require('@expo/config-plugins/build/utils/generateCode');
const path = require('path');
const fs = require('fs');

// Ścieżki 24×24 z lucide-react-native (sun, moon, cloud-*), circle → łuki.
const ICONS = {
  wx_sun: [
    "M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0",
    "M12 2v2",
    "M12 20v2",
    "m4.93 4.93 1.41 1.41",
    "m17.66 17.66 1.41 1.41",
    "M2 12h2",
    "M20 12h2",
    "m6.34 17.66-1.41 1.41",
    "m19.07 4.93-1.41 1.41"
  ],
  wx_moon: [
    "M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"
  ],
  wx_cloud_sun: [
    "M12 2v2",
    "m4.93 4.93 1.41 1.41",
    "M20 12h2",
    "m19.07 4.93-1.41 1.41",
    "M15.947 12.65a4 4 0 0 0-5.925-4.128",
    "M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"
  ],
  wx_cloud_moon: [
    "M13 16a3 3 0 0 1 0 6H7a5 5 0 1 1 4.9-6z",
    "M18.376 14.512a6 6 0 0 0 3.461-4.127c.148-.625-.659-.97-1.248-.714a4 4 0 0 1-5.259-5.26c.255-.589-.09-1.395-.716-1.248a6 6 0 0 0-4.594 5.36"
  ],
  wx_cloud: [
    "M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"
  ],
  wx_cloud_fog: [
    "M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242",
    "M16 17H7",
    "M17 21H9"
  ],
  wx_cloud_drizzle: [
    "M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242",
    "M8 19v1",
    "M8 14v1",
    "M16 19v1",
    "M16 14v1",
    "M12 21v1",
    "M12 16v1"
  ],
  wx_cloud_rain: [
    "M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242",
    "M16 14v6",
    "M8 14v6",
    "M12 16v6"
  ],
  wx_cloud_snow: [
    "M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242",
    "M8 15h.01",
    "M8 19h.01",
    "M12 17h.01",
    "M12 21h.01",
    "M16 15h.01",
    "M16 19h.01"
  ],
  wx_cloud_lightning: [
    "M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973",
    "m13 12-3 5h4l-3 5"
  ]
};

const PIXEL = require('../src/data/pixelWeather.json');
// nazwa drawable (z kotlinowego iconFor) → scena pixel art
const PIXEL_FOR = {
  wx_sun: 'sun', wx_moon: 'night', wx_cloud_sun: 'partly', wx_cloud_moon: 'partlyNight', wx_cloud: 'cloud',
  wx_cloud_fog: 'fog', wx_cloud_drizzle: 'drizzle', wx_cloud_rain: 'rain', wx_cloud_snow: 'snow', wx_cloud_lightning: 'storm',
};

/** Ikona pixel art → vector drawable: jeden <path> na kolor, piksele jako prostokąty. */
function pixelVectorXml(key) {
  const def = PIXEL.icons[key] || PIXEL.icons.cloud;
  const pal = Object.assign({}, PIXEL.pal, PIXEL.cloudPal[def.cloud], def.snowWhite ? { W: '#F8FAFC' } : {});
  const byColor = {};
  for (const [name, dx, dy] of def.layers) {
    PIXEL.sprites[name].forEach((row, y) => {
      let x = 0;
      while (x < row.length) {
        const ch = row[x];
        if (ch === '.') { x++; continue; }
        let w = 1;
        while (row[x + w] === ch) w++;
        const fill = pal[ch] || '#FFFFFF';
        (byColor[fill] = byColor[fill] || []).push('M' + (x + dx) + ' ' + (y + dy) + 'h' + w + 'v1h-' + w + 'z');
        x += w;
      }
    });
  }
  // kolejność warstw zachowana przez kolejność kolorów w Object.entries (wstawianie) — chmura po słońcu
  const paths = Object.entries(byColor).map(([fill, d]) => '    <path android:pathData="' + d.join('') + '" android:fillColor="#FF' + fill.slice(1).toUpperCase() + '" />').join('\n');
  const [gw, gh] = PIXEL.grid;
  return '<?xml version="1.0" encoding="utf-8"?>\n<vector xmlns:android="http://schemas.android.com/apk/res/android"\n'
    + '    android:width="' + gw * 2 + 'dp"\n    android:height="' + gh * 2 + 'dp"\n'
    + '    android:viewportWidth="' + gw + '"\n    android:viewportHeight="' + gh + '">\n' + paths + '\n</vector>\n';
}

const PROVIDER_CLASS = 'WeatherWidgetProvider';
const MODULE_CLASS = 'WeatherWidgetModule';
const PACKAGE_CLASS = 'WeatherWidgetPackage';
const SLOTS = 5;
const SCHEME = 'sapp2';

function providerKotlin(pkg) {
  const ids = (p) => Array.from({ length: SLOTS }, (_, i) => `R.id.wx_${p}${i}`).join(', ');
  const iconCases = Object.keys(ICONS).map((n) => `        "${n}" -> R.drawable.${n}`).join('\n');
  return `package ${pkg}

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.net.Uri
import android.os.Bundle
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

// Auto-generated by plugins/withWeatherWidget.js — do not edit here.
class ${PROVIDER_CLASS} : AppWidgetProvider() {
  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    updateAll(context)
    val snap = readSnapshot(context)
    val age = System.currentTimeMillis() - snap.optLong("fetchedAt", 0L)
    if (snap.has("lat") && snap.has("lon") && age > STALE_MS) {
      val pending = goAsync()
      Thread {
        try { refresh(context, snap) } catch (e: Exception) {} finally { pending.finish() }
      }.start()
    }
  }

  override fun onAppWidgetOptionsChanged(context: Context, appWidgetManager: AppWidgetManager, appWidgetId: Int, newOptions: Bundle) {
    super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions)
    updateAll(context)
  }

  companion object {
    const val FILE = "widget_weather.json"
    // Wygląd wspólny z widgetem Zadań (te same SharedPreferences i klucze).
    private const val PREFS_NAME = "TasksWidgetPrefs"
    private const val STALE_MS = 55L * 60 * 1000
    private const val SLOTS = ${SLOTS}
    private val COL_IDS = intArrayOf(${ids('hcol')})
    private val T_IDS = intArrayOf(${ids('ht')})
    private val ICON_IDS = intArrayOf(${ids('hicon')})
    private val TEMP_IDS = intArrayOf(${ids('htemp')})
    private val POP_IDS = intArrayOf(${ids('hpop')})

    fun readSnapshot(context: Context): JSONObject = try {
      val f = File(context.filesDir, FILE)
      if (f.exists()) JSONObject(f.readText()) else JSONObject()
    } catch (e: Exception) { JSONObject() }

    private fun iconRes(name: String): Int = when (name) {
${iconCases}
      else -> R.drawable.wx_cloud
    }

    // Port utils/weather.ts's weatherCodeInfo (kody WMO).
    private fun iconFor(code: Int, isDay: Boolean): String = when {
      code == 0 || code == 1 -> if (isDay) "wx_sun" else "wx_moon"
      code == 2 -> if (isDay) "wx_cloud_sun" else "wx_cloud_moon"
      code == 45 || code == 48 -> "wx_cloud_fog"
      code in 51..57 -> "wx_cloud_drizzle"
      code in 61..67 || code in 80..82 -> "wx_cloud_rain"
      code in 71..77 || code == 85 || code == 86 -> "wx_cloud_snow"
      code >= 95 -> "wx_cloud_lightning"
      else -> "wx_cloud"
    }

    // Port utils/weather.ts's weatherToneKey/WEATHER_TONES — kolor ikony (2026-11-14).
    private fun colorFor(code: Int, isDay: Boolean): String = when {
      code == 0 || code == 1 -> if (isDay) "#FBBF24" else "#C7D2FE"
      code == 2 -> if (isDay) "#F5C451" else "#A5B4FC"
      code == 45 || code == 48 -> "#94A3B8"
      code == 56 || code == 57 || code == 66 || code == 67 -> "#67E8F9"
      code in 51..55 -> "#7DD3FC"
      code == 65 || code == 82 -> "#2563EB"
      code == 61 || code == 63 || code == 80 || code == 81 -> "#60A5FA"
      code in 71..77 || code == 85 || code == 86 -> "#F8FAFC"
      code >= 95 -> "#A78BFA"
      else -> "#A3A3A3"
    }


    // Czytelność na ciemnym tle (2026-11-14) — ta sama formuła co src/utils/readableColor.ts.
    private fun lin(c: Int): Double { val s = c / 255.0; return if (s <= 0.03928) s / 12.92 else Math.pow((s + 0.055) / 1.055, 2.4) }
    private fun lum(c: Int): Double = 0.2126 * lin(Color.red(c)) + 0.7152 * lin(Color.green(c)) + 0.0722 * lin(Color.blue(c))
    fun readable(hex: String): Int {
      val c = try { Color.parseColor(hex) } catch (e: Exception) { return Color.parseColor("#D6D6D6") }
      if (lum(c) >= 0.3) return c
      var t = 0.05
      while (t <= 1.0001) {
        val m = Color.rgb(
          (Color.red(c) + (255 - Color.red(c)) * t).toInt(),
          (Color.green(c) + (255 - Color.green(c)) * t).toInt(),
          (Color.blue(c) + (255 - Color.blue(c)) * t).toInt())
        if (lum(m) >= 0.3) return m
        t += 0.05
      }
      return Color.WHITE
    }

    private fun tint(v: RemoteViews, id: Int, hex: String) {
      try { v.setInt(id, "setColorFilter", readable(hex)) } catch (e: Exception) {}
    }

    // Jezyk widgetu (2026-12-17): ten sam plik co w appce (src/i18n/lang.ts, filesDir/lang-pref.txt).
    fun isEn(context: Context): Boolean = try {
      val f = java.io.File(context.filesDir, "lang-pref.txt")
      val p = if (f.exists()) f.readText().trim() else "pl"
      p == "en" || (p == "system" && !java.util.Locale.getDefault().language.startsWith("pl"))
    } catch (e: Exception) { false }
    @Volatile private var en = false

    private fun labelFor(code: Int, isDay: Boolean): String = if (en) labelEn(code, isDay) else labelPl(code, isDay)

    private fun labelEn(code: Int, isDay: Boolean): String = when {
      code == 0 -> if (isDay) "Sunny" else "Clear"
      code == 1 -> if (isDay) "Mostly sunny" else "Mostly clear"
      code == 2 -> "Partly cloudy"
      code == 3 -> "Cloudy"
      code == 45 || code == 48 -> "Fog"
      code in 51..55 -> "Drizzle"
      code == 56 || code == 57 -> "Freezing drizzle"
      code == 61 -> "Light rain"
      code == 63 -> "Rain"
      code == 65 -> "Heavy rain"
      code == 66 || code == 67 -> "Freezing rain"
      code == 75 -> "Heavy snow"
      code in 71..77 -> "Snow"
      code == 82 -> "Violent showers"
      code in 80..81 -> "Showers"
      code == 85 || code == 86 -> "Snow showers"
      code >= 95 -> "Thunderstorm"
      else -> "Cloudy"
    }

    private fun labelPl(code: Int, isDay: Boolean): String = when {
      code == 0 -> if (isDay) "Słonecznie" else "Bezchmurnie"
      code == 1 -> if (isDay) "Przeważnie słonecznie" else "Przeważnie bezchmurnie"
      code == 2 -> "Częściowe zachmurzenie"
      code == 3 -> "Pochmurno"
      code == 45 || code == 48 -> "Mgła"
      code in 51..55 -> "Mżawka"
      code == 56 || code == 57 -> "Marznąca mżawka"
      code == 61 -> "Słaby deszcz"
      code == 63 -> "Deszcz"
      code == 65 -> "Ulewa"
      code == 66 || code == 67 -> "Marznący deszcz"
      code == 75 -> "Intensywny śnieg"
      code in 71..77 -> "Śnieg"
      code == 82 -> "Gwałtowne przelotne opady"
      code in 80..81 -> "Przelotny deszcz"
      code == 85 || code == 86 -> "Przelotny śnieg"
      code >= 95 -> "Burza"
      else -> "Pochmurno"
    }

    private fun fmtTemp(t: Double): String = "\${Math.round(t).toInt()}°"

    // Samodzielne odświeżenie (co ~30 min, gdy appka zamknięta) — ten sam
    // format co utils/widgetWeather.ts's buildWeatherWidgetSnapshot.
    private fun refresh(context: Context, old: JSONObject) {
      en = isEn(context)
      val lat = old.getDouble("lat")
      val lon = old.getDouble("lon")
      val url = URL(String.format(Locale.US,
        "https://api.open-meteo.com/v1/forecast?latitude=%.3f&longitude=%.3f&timezone=auto&forecast_days=2" +
        "&current=temperature_2m,apparent_temperature,weather_code,is_day" +
        "&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,is_day" +
        "&daily=temperature_2m_max,temperature_2m_min", lat, lon))
      val conn = url.openConnection() as HttpURLConnection
      conn.connectTimeout = 7000
      conn.readTimeout = 7000
      val body = try { conn.inputStream.bufferedReader().use { it.readText() } } finally { conn.disconnect() }
      val snap = fromForecast(JSONObject(body), old.optString("place", ""), lat, lon)
      File(context.filesDir, FILE).writeText(snap.toString())
      updateAll(context)
    }

    private fun fromForecast(fc: JSONObject, place: String, lat: Double, lon: Double): JSONObject {
      val cur = fc.getJSONObject("current")
      val code = cur.optInt("weather_code", 3)
      val isDay = cur.optInt("is_day", 1) == 1
      val h = fc.getJSONObject("hourly")
      val times = h.getJSONArray("time")
      val temps = h.optJSONArray("temperature_2m")
      val pops = h.optJSONArray("precipitation_probability")
      val precs = h.optJSONArray("precipitation")
      val codes = h.optJSONArray("weather_code")
      val days = h.optJSONArray("is_day")
      val nowHour = cur.optString("time", "").take(13)
      var start = 0
      for (i in 0 until times.length()) { if (times.getString(i).take(13) >= nowHour) { start = i; break } }
      fun wet(i: Int): Boolean = (precs?.optDouble(i, 0.0) ?: 0.0) >= 0.1 || (pops?.optInt(i, 0) ?: 0) >= 60
      fun hm(i: Int): String = times.getString(i).substring(11, 16)

      val end = minOf(times.length(), start + 12)
      var line = ""
      var rain = false
      if (end > start) {
        if (wet(start)) {
          rain = true
          var dry = -1
          for (i in start until end) if (!wet(i)) { dry = i; break }
          line = if (dry < 0) (if (en) "raining, a few more hours" else "pada, jeszcze kilka godzin") else (if (en) "rain until about \${hm(dry)}" else "pada do ok. \${hm(dry)}")
        } else {
          var w = -1
          for (i in start until end) if (wet(i)) { w = i; break }
          if (w < 0) line = if (en) "no rain for 12 h" else "bez deszczu przez 12 h" else { line = if (en) "rain around \${hm(w)}" else "deszcz ok. \${hm(w)}"; rain = true }
        }
      }

      val hours = JSONArray()
      var k = 1
      while (hours.length() < SLOTS) {
        val i = start + 3 * k
        k++
        if (i >= times.length()) break
        val pop = pops?.optInt(i, 0) ?: 0
        hours.put(JSONObject()
          .put("t", hm(i))
          .put("icon", iconFor(codes?.optInt(i, 3) ?: 3, (days?.optInt(i, 1) ?: 1) == 1))
          .put("color", colorFor(codes?.optInt(i, 3) ?: 3, (days?.optInt(i, 1) ?: 1) == 1))
          .put("temp", fmtTemp(temps?.optDouble(i, 0.0) ?: 0.0))
          .put("pop", if (pop >= 20) "\$pop%" else ""))
      }
      val d = fc.optJSONObject("daily")
      val hi = d?.optJSONArray("temperature_2m_max")?.optDouble(0, 0.0) ?: 0.0
      val lo = d?.optJSONArray("temperature_2m_min")?.optDouble(0, 0.0) ?: 0.0
      return JSONObject()
        .put("place", place).put("lat", lat).put("lon", lon)
        .put("fetchedAt", System.currentTimeMillis())
        .put("temp", fmtTemp(cur.optDouble("temperature_2m", 0.0)))
        .put("feels", fmtTemp(cur.optDouble("apparent_temperature", cur.optDouble("temperature_2m", 0.0))))
        .put("label", labelFor(code, isDay))
        .put("icon", iconFor(code, isDay))
        .put("color", colorFor(code, isDay))
        .put("hi", fmtTemp(hi)).put("lo", fmtTemp(lo))
        .put("line", line).put("rain", rain)
        .put("hours", hours)
    }

    private fun bgBitmap(context: Context, argb: Int): Bitmap {
      val d = context.resources.displayMetrics.density
      val w = (300 * d).toInt().coerceAtLeast(1)
      val h = (160 * d).toInt().coerceAtLeast(1)
      val radius = 22f * d
      val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
      val canvas = Canvas(bmp)
      val rect = RectF(1f, 1f, w - 1f, h - 1f)
      canvas.drawRoundRect(rect, radius, radius, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = argb; style = Paint.Style.FILL })
      val strokeAlpha = (Color.alpha(argb) * 0x22 / 255).coerceIn(0, 255)
      canvas.drawRoundRect(rect, radius, radius, Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = (strokeAlpha shl 24) or 0x00FFFFFF; style = Paint.Style.STROKE; strokeWidth = d
      })
      return bmp
    }

    fun updateAll(context: Context) {
      try {
        val mgr = AppWidgetManager.getInstance(context)
        val ids = mgr.getAppWidgetIds(ComponentName(context, ${PROVIDER_CLASS}::class.java))
        if (ids.isEmpty()) return
        val snap = readSnapshot(context)
        for (id in ids) {
          // Niski widget (1 rząd kafli) → bez prognozy godzinowej.
          val minH = mgr.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0)
          mgr.updateAppWidget(id, buildViews(context, snap, minH == 0 || minH >= 110))
        }
      } catch (e: Exception) {}
    }

    private fun buildViews(context: Context, snap: JSONObject, showHours: Boolean): RemoteViews {
      en = isEn(context)
      val v = RemoteViews(context.packageName, R.layout.weather_widget)
      val p = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      // Własny wygląd Pogody (2026-11-14, "wx_*"); brak → wspólny z Zadań (stare ustawienia).
      val opacity = p.getInt("wx_bg_opacity", p.getInt("bg_opacity", 100)).coerceIn(0, 100)
      if (opacity <= 0) {
        v.setViewVisibility(R.id.wx_bg_image, View.GONE)
      } else {
        v.setViewVisibility(R.id.wx_bg_image, View.VISIBLE)
        try {
          val rgb = Color.parseColor(p.getString("wx_bg_color", null) ?: p.getString("bg_color", "#141414") ?: "#141414") and 0x00FFFFFF
          val argb = ((opacity * 255 / 100).coerceIn(0, 255) shl 24) or rgb
          v.setImageViewBitmap(R.id.wx_bg_image, bgBitmap(context, argb))
        } catch (e: Exception) {
          v.setViewVisibility(R.id.wx_bg_image, View.GONE)
        }
      }
      val mult = when (p.getString("wx_text_scale", null) ?: p.getString("text_scale", "medium")) { "small" -> 0.85f; "large" -> 1.2f; else -> 1f }
      v.setTextViewTextSize(R.id.wx_temp, TypedValue.COMPLEX_UNIT_SP, 38f * mult)
      v.setTextViewTextSize(R.id.wx_label, TypedValue.COMPLEX_UNIT_SP, 13f * mult)
      v.setTextViewTextSize(R.id.wx_hilo, TypedValue.COMPLEX_UNIT_SP, 12f * mult)
      v.setTextViewTextSize(R.id.wx_line, TypedValue.COMPLEX_UNIT_SP, 12f * mult)
      for (i in 0 until SLOTS) {
        v.setTextViewTextSize(T_IDS[i], TypedValue.COMPLEX_UNIT_SP, 10f * mult)
        v.setTextViewTextSize(TEMP_IDS[i], TypedValue.COMPLEX_UNIT_SP, 12f * mult)
        v.setTextViewTextSize(POP_IDS[i], TypedValue.COMPLEX_UNIT_SP, 9.5f * mult)
      }

      val open = Intent(Intent.ACTION_VIEW, Uri.parse("${SCHEME}://weather")).apply { setPackage(context.packageName) }
      v.setOnClickPendingIntent(R.id.wx_root, PendingIntent.getActivity(
        context, 2, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))

      if (!snap.has("temp")) {
        v.setTextViewText(R.id.wx_place, if (en) "WEATHER" else "POGODA")
        v.setTextViewText(R.id.wx_updated, "")
        v.setTextViewText(R.id.wx_temp, "--")
        v.setTextViewText(R.id.wx_label, if (en) "Open the app to get the weather" else "Otwórz appkę, żeby pobrać pogodę")
        v.setTextViewText(R.id.wx_hilo, "")
        v.setTextViewText(R.id.wx_line, "")
        v.setViewVisibility(R.id.wx_hours, View.GONE)
        return v
      }
      v.setTextViewText(R.id.wx_place, snap.optString("place").uppercase(Locale.getDefault()))
      val at = snap.optLong("fetchedAt", 0L)
      v.setTextViewText(R.id.wx_updated, if (at > 0) SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date(at)) else "")
      // duża = odczuwalna (stary zapis bez "feels" → termometr); obok: termometr + zakres dnia
      v.setTextViewText(R.id.wx_temp, if (snap.has("feels")) snap.optString("feels") else snap.optString("temp"))
      v.setTextViewText(R.id.wx_label, snap.optString("label"))
      v.setTextViewText(R.id.wx_hilo, (if (snap.has("feels")) (if (en) "actual " else "termometr ") + snap.optString("temp") + " · " else "") + snap.optString("hi") + " / " + snap.optString("lo"))
      v.setTextViewText(R.id.wx_line, snap.optString("line"))
      v.setTextColor(R.id.wx_line, Color.parseColor(if (snap.optBoolean("rain", false)) "#6C9EFF" else "#ADADAD"))
      v.setImageViewResource(R.id.wx_icon, iconRes(snap.optString("icon")))

      val hours = snap.optJSONArray("hours") ?: JSONArray()
      v.setViewVisibility(R.id.wx_hours, if (showHours && hours.length() > 0) View.VISIBLE else View.GONE)
      for (i in 0 until SLOTS) {
        val h = hours.optJSONObject(i)
        if (h == null) { v.setViewVisibility(COL_IDS[i], View.GONE); continue }
        v.setViewVisibility(COL_IDS[i], View.VISIBLE)
        v.setTextViewText(T_IDS[i], h.optString("t"))
        v.setTextViewText(TEMP_IDS[i], h.optString("temp"))
        v.setTextViewText(POP_IDS[i], h.optString("pop"))
        v.setImageViewResource(ICON_IDS[i], iconRes(h.optString("icon")))
      }
      return v
    }
  }
}
`;
}

function moduleKotlin(pkg) {
  return `package ${pkg}

import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

// Auto-generated by plugins/withWeatherWidget.js — do not edit here.
class ${MODULE_CLASS}(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
  override fun getName(): String = "WeatherWidget"

  @ReactMethod
  fun requestUpdate() {
    ${PROVIDER_CLASS}.updateAll(reactApplicationContext)
  }

  // Osobny wygląd Pogody (2026-11-14) — klucze "wx_*" w tych samych SharedPreferences.
  @ReactMethod
  fun setAppearance(opacityPct: Double, color: String, textScale: String) {
    reactApplicationContext.getSharedPreferences("TasksWidgetPrefs", android.content.Context.MODE_PRIVATE).edit()
      .putInt("wx_bg_opacity", opacityPct.toInt())
      .putString("wx_bg_color", color)
      .putString("wx_text_scale", textScale)
      .apply()
    ${PROVIDER_CLASS}.updateAll(reactApplicationContext)
  }
}
`;
}

function packageKotlin(pkg) {
  return `package ${pkg}

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

// Auto-generated by plugins/withWeatherWidget.js — do not edit here.
class ${PACKAGE_CLASS} : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(${MODULE_CLASS}(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;
}

function hourColXml(i) {
  return `            <LinearLayout
                android:id="@+id/wx_hcol${i}"
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_weight="1"
                android:orientation="vertical"
                android:gravity="center_horizontal">
                <TextView
                    android:id="@+id/wx_ht${i}"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:textColor="#A3A3A3"
                    android:textSize="10sp" />
                <ImageView
                    android:id="@+id/wx_hicon${i}"
                    android:layout_width="18dp"
                    android:layout_height="18dp"
                    android:layout_marginTop="2dp"
                    android:src="@drawable/wx_cloud" />
                <TextView
                    android:id="@+id/wx_htemp${i}"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:layout_marginTop="2dp"
                    android:textColor="#F2F2F2"
                    android:textStyle="bold"
                    android:textSize="12sp" />
                <TextView
                    android:id="@+id/wx_hpop${i}"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:textColor="#6C9EFF"
                    android:textSize="9.5sp" />
            </LinearLayout>
`;
}

function layoutXml() {
  const cols = Array.from({ length: SLOTS }, (_, i) => hourColXml(i)).join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/wx_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent">

    <ImageView
        android:id="@+id/wx_bg_image"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:scaleType="fitXY" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:orientation="vertical"
        android:paddingStart="16dp"
        android:paddingEnd="16dp"
        android:paddingTop="14dp"
        android:paddingBottom="14dp">

        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:orientation="horizontal">
            <TextView
                android:id="@+id/wx_place"
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_weight="1"
                android:maxLines="1"
                android:ellipsize="end"
                android:text="POGODA"
                android:textColor="#A3A3A3"
                android:textSize="10sp"
                android:textStyle="bold"
                android:letterSpacing="0.08" />
            <TextView
                android:id="@+id/wx_updated"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:textColor="#A3A3A3"
                android:textSize="10sp" />
        </LinearLayout>

        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="2dp"
            android:orientation="horizontal"
            android:gravity="center_vertical">
            <ImageView
                android:id="@+id/wx_icon"
                android:layout_width="36dp"
                android:layout_height="36dp"
                android:src="@drawable/wx_cloud" />
            <TextView
                android:id="@+id/wx_temp"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:layout_marginStart="8dp"
                android:text="--"
                android:textColor="#F2F2F2"
                android:textStyle="bold"
                android:textSize="38sp" />
            <LinearLayout
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_weight="1"
                android:layout_marginStart="10dp"
                android:orientation="vertical">
                <TextView
                    android:id="@+id/wx_label"
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content"
                    android:maxLines="1"
                    android:ellipsize="end"
                    android:textColor="#D6D6D6"
                    android:textStyle="bold"
                    android:textSize="13sp" />
                <TextView
                    android:id="@+id/wx_hilo"
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content"
                    android:maxLines="1"
                    android:textColor="#ADADAD"
                    android:textSize="12sp" />
            </LinearLayout>
        </LinearLayout>

        <TextView
            android:id="@+id/wx_line"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:maxLines="1"
            android:ellipsize="end"
            android:textColor="#ADADAD"
            android:textStyle="bold"
            android:textSize="12sp" />

        <LinearLayout
            android:id="@+id/wx_hours"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="8dp"
            android:orientation="horizontal">
${cols}
        </LinearLayout>
    </LinearLayout>
</FrameLayout>
`;
}

function vectorXml(paths) {
  const ps = paths.map((d) => `    <path
        android:pathData="${d}"
        android:fillColor="#00000000"
        android:strokeColor="#FFD6D6D6"
        android:strokeWidth="2"
        android:strokeLineCap="round"
        android:strokeLineJoin="round" />`).join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
${ps}
</vector>
`;
}

function widgetInfoXml() {
  return `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="250dp"
    android:minHeight="110dp"
    android:minResizeWidth="180dp"
    android:minResizeHeight="60dp"
    android:targetCellWidth="4"
    android:targetCellHeight="2"
    android:updatePeriodMillis="3600000"
    android:initialLayout="@layout/weather_widget"
    android:resizeMode="horizontal|vertical"
    android:widgetCategory="home_screen"
    android:description="@string/weather_widget_description"
    android:previewLayout="@layout/weather_widget" />
`;
}

function withSources(config) {
  return withDangerousMod(config, ['android', async (cfg) => {
    const pkg = (cfg.android && cfg.android.package) || 'com.sokki.sapp2';
    const javaDir = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'java', ...pkg.split('.'));
    fs.mkdirSync(javaDir, { recursive: true });
    fs.writeFileSync(path.join(javaDir, `${PROVIDER_CLASS}.kt`), providerKotlin(pkg), 'utf8');
    fs.writeFileSync(path.join(javaDir, `${MODULE_CLASS}.kt`), moduleKotlin(pkg), 'utf8');
    fs.writeFileSync(path.join(javaDir, `${PACKAGE_CLASS}.kt`), packageKotlin(pkg), 'utf8');

    const resDir = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
    for (const d of ['layout', 'drawable', 'xml', 'values']) fs.mkdirSync(path.join(resDir, d), { recursive: true });
    fs.writeFileSync(path.join(resDir, 'layout', 'weather_widget.xml'), layoutXml(), 'utf8');
    for (const name of Object.keys(ICONS)) fs.writeFileSync(path.join(resDir, 'drawable', `${name}.xml`), pixelVectorXml(PIXEL_FOR[name]), 'utf8');
    fs.writeFileSync(path.join(resDir, 'xml', 'weather_widget_info.xml'), widgetInfoXml(), 'utf8');
    fs.writeFileSync(path.join(resDir, 'values', 'weather_widget_strings.xml'),
      '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <string name="weather_widget_description">Pogoda teraz, deszcz i najbliższe godziny</string>\n</resources>\n', 'utf8');
    return cfg;
  }]);
}

function withManifest(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    if (!Array.isArray(app.receiver)) app.receiver = [];
    const receiverName = `.${PROVIDER_CLASS}`;
    if (!app.receiver.some((r) => r.$ && r.$['android:name'] === receiverName)) {
      app.receiver.push({
        $: { 'android:name': receiverName, 'android:exported': 'false', 'android:label': 'Pogoda' },
        'intent-filter': [{ action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } }] }],
        'meta-data': [{ $: { 'android:name': 'android.appwidget.provider', 'android:resource': '@xml/weather_widget_info' } }],
      });
    }
    return cfg;
  });
}

function withPackageRegistration(config) {
  return withMainApplication(config, (cfg) => {
    cfg.modResults.contents = mergeContents({
      tag: 'sapp2-weather-widget-package',
      src: cfg.modResults.contents,
      newSrc: `              add(${PACKAGE_CLASS}())`,
      anchor: /\/\/\s*add\(MyReactNativePackage\(\)\)/,
      offset: 1,
      comment: '              //',
    }).contents;
    return cfg;
  });
}

module.exports = function withWeatherWidget(config) {
  config = withSources(config);
  config = withManifest(config);
  config = withPackageRegistration(config);
  return config;
};
