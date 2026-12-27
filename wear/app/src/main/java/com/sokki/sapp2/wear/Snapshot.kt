package com.sokki.sapp2.wear

import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

// Wspólne dla appki, kafelka i usługi w tle: gdzie leży ostatni snapshot z telefonu.
object Snapshot {
    const val PREFS = "sapp2_wear"
    const val KEY = "snap"
    val PL: Locale = Locale("pl", "PL")
    fun money(v: Double): String = String.format(PL, "%.2f zł", v).replace("-", "−")

    // Język (2026-12-19, user: "tłumaczenia na zegarek po angielsku"): jak appka na telefonie —
    // snapshot "lang" ("pl"/"en", src/utils/wearSnapshot.ts). Snapshot bez pola (stary telefon) →
    // polski; zanim przyjdzie pierwszy snapshot → język systemu zegarka. Kwoty zostają "12,50 zł" jak na telefonie.
    @Volatile var en: Boolean = Locale.getDefault().language == "en"
        private set
    fun applyLang(snap: JSONObject?) {
        en = if (snap == null) Locale.getDefault().language == "en" else snap.optString("lang", "pl") == "en"
    }
    /** Ostatni zapisany snapshot → język (kafelek, humor — działają bez MainActivity). */
    fun applyLangJson(json: String?) = applyLang(try { if (json != null) JSONObject(json) else null } catch (e: Exception) { null })
    /** Locale do dat ("pt. 19 gru" / "Fri 19 Dec"). */
    fun loc(): Locale = if (en) Locale.ENGLISH else PL

    /** Czas zbudowania snapshotu na telefonie (0 = brak). */
    fun time(json: String?): Long = try { if (json != null) JSONObject(json).optLong("t", 0L) else 0L } catch (e: Exception) { 0L }

    /** Czy snapshot jest z wczoraj: jego "jutro" to dzisiaj. */
    fun isYesterday(snap: JSONObject): Boolean =
        snap.optString("day", "") == SimpleDateFormat("yyyy-MM-dd", Locale.US).format(java.util.Calendar.getInstance().apply { add(java.util.Calendar.DAY_OF_YEAR, -1) }.time)

    /** Zadanie odhaczone na zegarku znika też z zapisanego snapshotu (2026-12-27) — wracało po ponownym otwarciu
     *  appki, a kafelek dalej je liczył. Następny snapshot z telefonu i tak go zastąpi. */
    fun withoutTask(json: String?, taskId: String): String? = try {
        val snap = JSONObject(json ?: "{}")
        val src = snap.optJSONArray("tasks") ?: org.json.JSONArray()
        val out = org.json.JSONArray()
        for (i in 0 until src.length()) {
            val o = src.optJSONObject(i) ?: continue
            if (o.optString("id") != taskId) { out.put(o); continue }
            if (snap.has("open")) snap.put("open", Math.max(0, snap.optInt("open") - 1))
            if (o.optBoolean("overdue") && snap.has("late")) snap.put("late", Math.max(0, snap.optInt("late") - 1))
        }
        snap.put("tasks", out)
        snap.toString()
    } catch (e: Exception) { json }

    fun withStep(json: String?, taskId: String, stepId: String, done: Boolean): String? = try {
        val snap = JSONObject(json ?: "{}")
        val tasks = snap.optJSONArray("tasks") ?: org.json.JSONArray()
        for (i in 0 until tasks.length()) {
            val o = tasks.optJSONObject(i) ?: continue
            if (o.optString("id") != taskId) continue
            val st = o.optJSONArray("steps") ?: continue
            for (k in 0 until st.length()) st.optJSONObject(k)?.let { if (it.optString("id") == stepId) it.put("done", done) }
        }
        snap.toString()
    } catch (e: Exception) { json }

    /** Czy snapshot jest z dzisiaj — inaczej "dziś" z telefonu jest nieaktualne (po północy). */
    fun isToday(snap: JSONObject): Boolean {
        val day = snap.optString("day", "")
        return day.isEmpty() || day == SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
    }
}

/** Tekst w języku appki: tr("Zapisz", "Save"). */
fun tr(pl: String, en: String): String = if (Snapshot.en) en else pl
