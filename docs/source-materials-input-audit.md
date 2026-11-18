# Source Materials Input Audit

**Audit Date:** 2026-11-19  
**Branch:** `research/complete-trading-knowledge-integration`  
**Authoritative Source Directory:** `research/source-materials/`  
**Verification Tooling:** PyMuPDF (`pymupdf`), Pillow (`PIL`), SHA-256 checksums, and direct visual page inspection.

---

## 1. Executive Summary

All six authoritative trading reference PDFs and the separately supplied EmperorBTC strategy image exist on `origin/main` in `research/source-materials/`, open cleanly without encryption or corruption, and are 100% readable across all **613 PDF pages** and **1 standalone image**.

Critical finding regarding preliminary extractions under `research/source-materials/extracted-text/`:
- Three preliminary Markdown files (`Candlestick-Trading-Bible.md`, `EmperorBTC-Trading-Manual.md`, and `Smart-Money-Concepts-Forex.md`) are **severely truncated** relative to the authoritative PDFs (capturing only ~23% to ~60% of the selectable text).
- `Wade-FX-Setups` (`4_5994601076114852448.pdf`) contains **36 low-text/image-only pages** (`< 40` selectable characters) where chart annotations and setup diagrams are embedded as raster images rather than selectable text.

---

## 2. Authoritative Source Inventory

| Source ID | Title | Filename | Format / Version | Size (Bytes) | SHA-256 | Page Count / Dimensions | Corrupt Pages | Status |
|---|---|---|---|---:|---|---|---:|---|
| `wade-fx-setups` | Wade FX Setups: Market Structure and Powerful Setups | `4_5994601076114852448.pdf` | PDF 1.4 | 6,576,614 | `b56f668a6f534f2c14f9a03fa526b64d9c9a8be9fd4e56ee90cdb035dee75331` | 153 pages | 0 | VERIFIED |
| `candlestick-trading-bible` | The Candlestick Trading Bible | `the-candlestick-trading-bible-(KohanFx.com).pdf` | PDF 1.5 | 2,971,546 | `bbd52e4b2537db2d499838e7b5af3b32809541ceef4114971b83f2afd5f382e3` | 168 pages | 0 | VERIFIED |
| `emperorbtc-manual` | EmperorBTC Trading Manual | `TA 2.pdf` | PDF 1.7 | 16,713,392 | `8e0252d2f2c357cb9b988990856cd9514c0b4520acb0df84d4fed1acead204d8` | 188 pages | 0 | VERIFIED |
| `emperorbtc-stop-loss` | EmperorBTC Stop Loss Masterclass | `Sl.pdf` | PDF 1.4 | 7,060,531 | `5e089c8a89c981f4be04319306c1be6dc68a6dca52ffc4ee520704e57c53494c` | 19 pages | 0 | VERIFIED |
| `rayner-reversal` | TradingWithRayner Trend Reversal Trading Strategy Guide | `The trend reversal trading strategy guide.pdf` | PDF 1.4 | 1,788,038 | `49df9d0e783b11878899139088af563046eca02c005b7b9bb3bdc86da6df3f58` | 18 pages | 0 | VERIFIED |
| `smart-money-concepts` | Smart Money Concepts in the Forex Market | `SMART MONEY CONCEPTS IN THE FOREX MARKET.pdf` | PDF 1.5 | 3,724,083 | `2a203429419074d9aa1ad792115ecc46de03f24207fcace7cbf0e372c2d92b0e` | 67 pages | 0 | VERIFIED |
| `emperorbtc-strategy-image` | EmperorBTC Crypto Day Trading Strategy 1 (Separate Image) | `E90030FD-7044-435D-B9C6-EF1D906E84E6.jpeg` | JPEG (RGB) | 138,094 | `37223f5c106a8ef1b44c1d766734503f3ca5cb0034d65f2f97914ff7c94bd171` | 900 x 506 px | N/A | VERIFIED |

---

## 3. Page Content Classification & Preliminary Extraction Completeness

| Source ID | Total Pages | Text-Only Pages | Mixed (Text + Visuals) | Image-Only / Low-Text (`<40` chars) | Low-Text Page Indexes (1-based) | Full PDF Selectable Chars | Preliminary `.md` Chars | Preliminary Truncation Gap |
|---|---:|---:|---:|---:|---|---:|---:|---|
| `wade-fx-setups` | 153 | 45 | 76 | 32 (+4 text <40) | 3, 6, 17, 24, 32–36, 40–44, 50, 54, 57, 60, 63–64, 66–67, 69–71, 76–77, 79, 84, 86, 92, 96, 98, 101–102, 118 | 18,879 | 24,422 | Chart-heavy slide deck; 36 pages require visual/OCR inspection |
| `candlestick-trading-bible` | 168 | 0 | 165 | 3 | 1 (cover), 116, 119 | 130,532 | 47,874 | **Severely truncated** (~36.7% of text) |
| `emperorbtc-manual` | 188 | 29 | 159 | 0 | None | 137,933 | 31,337 | **Severely truncated** (~22.7% of text) |
| `emperorbtc-stop-loss` | 19 | 6 | 13 | 0 | None | 8,054 | 9,430 | Complete (formatting overhead in `.md`) |
| `rayner-reversal` | 18 | 0 | 17 | 1 | 1 (cover) | 15,552 | 18,478 | Complete (formatting overhead in `.md`) |
| `smart-money-concepts` | 67 | 18 | 49 | 0 | None | 91,892 | 55,314 | **Truncated** (~60.2% of text) |

---

## 4. PDF Metadata Inspection

- **`4_5994601076114852448.pdf`**: Creator/Producer `Soda PDF`, title `MergedFile`, modified `2020-11-28`, unencrypted.
- **`the-candlestick-trading-bible-(KohanFx.com).pdf`**: Author `Bella Ealie`, title `THE CANDLESTICK TRADING BIBLE`, Creator `www.convertapi.com`, Producer `A-PDF Watermark 4.7.6`, created `2018-05-04`, unencrypted.
- **`TA 2.pdf`**: Author `Tom Cryan` (metadata), Creator/Producer `Microsoft Word 2019`, created `2021-04-13`, unencrypted.
- **`Sl.pdf`**: Author `Pauline Taton` (Canva template metadata), title `Copy of Price action`, Creator/Producer `Canva`, created `2021-09-16`, unencrypted.
- **`The trend reversal trading strategy guide.pdf`**: Creator `Acrobat PDFMaker 19 for Word`, created `2018-12-20`, unencrypted.
- **`SMART MONEY CONCEPTS IN THE FOREX MARKET.pdf`**: Author `Bikesh Maskey`, Creator `Microsoft Word 2016`, Producer `www.ilovepdf.com`, created `2021-09-30`, unencrypted.

---

## 5. Audit Conclusion

All 7 source inputs are verified, intact, uncorrupted, and ready for full text + visual extraction (Phase Two). No missing or corrupt files were encountered.
