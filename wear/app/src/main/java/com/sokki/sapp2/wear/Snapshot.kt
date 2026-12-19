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

    /** Czy snapshot jest z dzisiaj — inaczej "dziś" z telefonu jest nieaktualne (po północy). */
    fun isToday(snap: JSONObject): Boolean {
        val day = snap.optString("day", "")
        return day.isEmpty() || day == SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
    }
}

/** Tekst w języku appki: tr("Zapisz", "Save"). */
fun tr(pl: String, en: String): String = if (Snapshot.en) en else pl
