# Source Extraction Coverage Report

**Generated:** 2026-11-19  
**Visual Assets Directory:** `research/source-materials/visual-assets/`  
**Page Index:** [`research/source-materials/visual-assets/page-index.json`](file:///home/deploy/Signal-engine/research/source-materials/visual-assets/page-index.json)  
**Visual Asset Index:** [`research/source-materials/visual-assets/index.json`](file:///home/deploy/Signal-engine/research/source-materials/visual-assets/index.json)

---

## 1. Extraction Summary

Every page of all six PDFs (613 pages total) and the standalone EmperorBTC strategy image were processed using PyMuPDF (`pymupdf`) and direct PDF visual inspection:

| Source ID | PDF Pages | Embedded Chart/Diagram Images Extracted | Full-Page Renders (Low-Text / Vector Diagrams) | Total Visual Assets Indexed | Disk Usage |
|---|---:|---:|---:|---:|---|
| `wade-fx-setups` | 153 | 89 | 45 | 134 | 14 MB |
| `candlestick-trading-bible` | 168 | 110 | 68 | 178 | 13 MB |
| `emperorbtc-manual` | 188 | 224 | 2 | 226 | 16 MB |
| `emperorbtc-stop-loss` | 19 | 18 | 0 | 18 | 6.2 MB |
| `rayner-reversal` | 18 | 21 | 1 | 22 | 1.3 MB |
| `smart-money-concepts` | 67 | 45 | 3 | 48 | 3.6 MB |
| `emperorbtc-strategy-image` | N/A (1 image) | 1 (standalone) | 0 | 1 | 140 KB |
| **Total** | **613** | **508** | **119** | **627** | **~54.2 MB** |

---

## 2. Deduplication & Storage Strategy

- Repeated template/background/logo `xref` images appearing on more than 3 pages of a PDF were excluded from embedded image extraction to avoid duplicating decorative headers, borders, and watermarks.
- Pages with `< 40` selectable text characters that contained images or vector drawings, as well as vector-diagram-heavy pages (`> 25` drawings) without extracted raster images, were rendered at 120 DPI JPEG (`quality=82`) so all charts, candlestick illustrations, and annotated diagrams remain visually inspectable.
- Every visual asset is linked in `index.json` to `source_id`, `source_filename`, `pdf_page_index_1` (1-based), `pdf_page_index_0` (0-based), `printed_page` (where present), `width`, `height`, `size_bytes`, and `sha256`.

---

## 3. Page-Index vs Printed Page Numbering

- `4_5994601076114852448.pdf` (`wade-fx-setups`): No PDF page labels embedded; 1-based PDF page index `1..153` used as canonical reference.
- `the-candlestick-trading-bible-(KohanFx.com).pdf`: Cover is PDF page 1; printed page numbers appear in page footers/content offset from PDF page index. Both `pdf_page_index_1` and printed page context are preserved in `docs/source-extractions/candlestick-trading-bible.md`.
- `TA 2.pdf` (`emperorbtc-manual`): 1-based PDF page index `1..188` tracked alongside section headings.
- `Sl.pdf` (`emperorbtc-stop-loss`): 1-based PDF page index `1..19`; no separate printed page numbers.
- `The trend reversal trading strategy guide.pdf` (`rayner-reversal`): 1-based PDF page index `1..18`.
- `SMART MONEY CONCEPTS IN THE FOREX MARKET.pdf` (`smart-money-concepts`): 1-based PDF page index `1..67`.
