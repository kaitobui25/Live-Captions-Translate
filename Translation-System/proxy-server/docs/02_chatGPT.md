Đúng hướng rồi.
Nếu bạn có thời gian preprocess trước meeting thì đây gần như là kiến trúc tốt nhất giữa:

* chất lượng
* tốc độ
* độ ổn định
* chi phí

cho realtime subtitle.

Vấn đề còn lại là:

> “Làm sao từ đống PDF/MD/TXT tạo ra glossary tốt?”

Thực tế có khá nhiều cách, từ dumb → smart.

---

# Kiến trúc tổng quát

```text id="20t67h"
Documents
(PDF/MD/Confluence/Notion)

    ↓ preprocess

Terminology Extraction

    ↓ review/edit

Glossary CSV/TSV

    ↓ upload

Google Translation Glossary

    ↓ runtime

Realtime subtitle translation
```

---

# Cách 1 — Manual glossary (thủ công)

## Flow

Bạn tự tạo:

```csv id="sh4lcx"
ja,en,vi
KPI,KPI,chỉ số KPI
オンボーディング,onboarding,onboard
会計年度,fiscal year,năm tài chính
売上計上,revenue recognition,ghi nhận doanh thu
```

rồi upload vào:
[Google Cloud Translation Glossary docs](https://cloud.google.com/translate/docs/advanced/glossary?utm_source=chatgpt.com)

---

## Ưu điểm

* chính xác nhất
* stable
* deterministic
* dễ debug
* rẻ

---

## Nhược điểm

* cực tốn công
* scale kém
* meeting mới phải update tay

---

## Hợp khi

* công ty ít domain
* thuật ngữ cố định
* Japanese corporate vocab

---

# Cách 2 — Regex / Rule-based extraction

## Ý tưởng

Parse document rồi tìm:

* ALL CAPS
* camelCase
* snake_case
* Katakana
* từ lặp nhiều lần
* từ nằm trong heading/table

Ví dụ:

```text id="hl98fk"
Project Athena
Revenue Recognition
QBR
KPI
Tenant Isolation
```

↓

extract candidate terms.

---

## Tool phổ biến

* spaCy
* regex
* fugashi / SudachiPy cho Japanese
* pdfplumber
* pymupdf

---

## Ưu điểm

* nhanh
* local
* free
* deterministic
* không cần AI

---

## Nhược điểm

* nhiều noise
* không hiểu ngữ nghĩa
* miss implicit terms

---

## Chất lượng thực tế

Khá ổn nếu:

* tài liệu kỹ thuật
* nhiều jargon
* nhiều heading

---

# Cách 3 — TF-IDF / statistical extraction

## Ý tưởng

Tìm:

* từ xuất hiện nhiều
* nhưng hiếm trong ngôn ngữ phổ thông

Ví dụ:

```text id="ydf9m7"
tenant isolation
revenue recognition
microservice mesh
observability
```

sẽ nổi bật hơn:

* today
* project
* meeting

---

## Tech

* sklearn TF-IDF
* KeyBERT
* YAKE

---

## Ưu điểm

* tự động hơn regex
* lọc noise tốt hơn

---

## Nhược điểm

* vẫn không hiểu context
* cần cleaning

---

# Cách 4 — LLM-assisted extraction (rất đáng dùng)

Đây là hướng tôi thấy hợp nhất với bạn.

---

## Flow

### B1

Parse PDF → text.

### B2

Chunk theo section.

### B3

Prompt LLM:

```text id="myn5jp"
Extract:
- technical terms
- business terms
- product names
- abbreviations
- Japanese corporate vocabulary

Return JSON:
{
  "source_term": "",
  "target_translation": "",
  "description": "",
  "confidence": 0-1
}
```

---

## B4

Review bằng tay.

### B5

Export CSV glossary.

---

# Ưu điểm cực lớn

LLM hiểu:

* ngữ cảnh
* domain
* viết tắt
* implied meaning

Ví dụ:

```text id="94e34k"
FY25 onboarding KPI
```

LLM hiểu:

* FY = fiscal year
* onboarding là HR onboarding

Rule-based khó làm được.

---

# Nhược điểm

* hallucination
* đôi khi dịch sai terminology
* cần human review

---

# Cách tốt nhất thực tế

KHÔNG dùng riêng 1 cách.

Mà:

# Hybrid pipeline

```text id="c6n1ax"
Regex/statistics
    ↓
candidate terms
    ↓
LLM normalize/explain/translate
    ↓
human review
    ↓
glossary
```

Đây là hướng production-grade.

---

# Cách 5 — Translation memory (rất mạnh)

Nhiều người bỏ sót cái này.

---

## Ý tưởng

Lưu lại:

```json id="vdq4zl"
{
  "source": "売上計上",
  "translated": "ghi nhận doanh thu"
}
```

mỗi lần meeting dịch.

---

## Sau vài tháng:

Bạn có:

* corporate translation memory
* consistency cực cao

---

## Giống CAT tools

Kiểu:

* SDL Trados
* memoQ
* Smartcat

---

# Cách 6 — Embedding / vector terminology retrieval

Advanced hơn.

---

## Ý tưởng

Khi subtitle tới:

```text id="r7icqr"
We need to revisit FY25 onboarding KPI.
```

embed câu đó →
search terminology DB →
inject relevant glossary subset.

---

## Ưu điểm

* glossary động
* scale lớn
* nhiều domain

---

## Nhược điểm

* overkill cho MVP
* complexity tăng mạnh

---

# Với Google Translation API v3 thì nên dùng kiểu nào?

Google glossary KHÔNG phải thần thánh.

Nó hợp với:

* exact terms
* phrase replacement
* fixed terminology

Nó KHÔNG giỏi:

* long context
* ambiguity
* syntax transformation

---

# Kiến trúc hợp lý nhất cho bạn

## Phase 1 — MVP

### Preprocess

* PDF → text
* LLM extract terminology
* human review
* export CSV

### Runtime

* Whisper/STT
* Google Translation v3 + glossary
* overlay

Đủ ngon rồi.

---

# Phase 2 — Improve

Thêm:

* translation memory
* auto glossary merge
* domain profiles

Ví dụ:

```text id="y4m8px"
finance_glossary.csv
hr_glossary.csv
infra_glossary.csv
```

trước meeting chọn:

* Finance
* HR
* Infra

---

# Phase 3 — Smart retrieval

Mới tính:

* embeddings
* semantic retrieval
* dynamic glossary injection
* fallback LLM

---

# Một điểm QUAN TRỌNG

Google glossary có giới hạn.

Không nên:

* nhét 50k terms
* phrase quá dài
* duplicate entries
* conflicting translations

Glossary tốt thường:

* 500–5000 terms
* curated
* clean
* domain-specific

---

# Kết luận

Nếu bạn:

* có thời gian preprocess
* muốn realtime ổn định
* muốn chi phí thấp
* muốn delay thấp

thì hướng mạnh nhất hiện tại là:

```text id="st8f0m"
Documents
  ↓
LLM terminology extraction
  ↓
Human review
  ↓
Glossary CSV
  ↓
Google Translation API v3
  ↓
Realtime subtitles
```

Đây là hướng khá “enterprise” chứ không phải workaround nữa.
