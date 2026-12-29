# Pomiar czytania paragonów na komputerze

Ten sam `plugins/ocr/ReceiptOcr.java`, który działa w telefonie. **Zdjęć paragonów nie wkładaj do repo** (adresy, karty, telefony).

```bash
# raz: biblioteka (wersja jak ORT w plugins/withReceiptOcr.js) i modele (prebuild zostawia je w node_modules/.cache/sapp2-ocr)
curl -LO https://repo1.maven.org/maven2/com/microsoft/onnxruntime/onnxruntime/1.22.0/onnxruntime-1.22.0.jar
javac -cp onnxruntime-1.22.0.jar -d out scripts/ocr-test/Cli.java plugins/ocr/ReceiptOcr.java
java -Dmax=3200 -Dth=2 -cp out:onnxruntime-1.22.0.jar com.sokki.sapp2.Cli det.onnx rec.onnx wynik.json zdjecia/*.jpg
```

PDF: `pdftoppm -jpeg -scale-to-x 1080 -scale-to-y -1 paragon.pdf strona`, potem `-Dpage=true` i strony po kolei; `joinPages()` skleja je w paragon.

`-Dturn=1|2|3` obraca zdjęcia, `-Dth` to liczba wątków. `wynik.json`: `[{f, dt, texts}]`; `texts` → `photoReceipts()` z
`src/utils/receiptPhotoText.ts`. Liczy się: suma, data, pozycje i czy `sure` nigdy nie przepuszcza złego odczytu.

Nowy model = nowe sumy kontrolne w `withReceiptOcr.js` **i** nowa tabela `CHARS`/`CLASSES` w `ReceiptOcr.java`: numer znaku to jego
miejsce w metadanych `character` modelu + 1 (0 = pusty, ostatni = spacja); czytaj je w Pythonie, bo Java gubi emoji.
