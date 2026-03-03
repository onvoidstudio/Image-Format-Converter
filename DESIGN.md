# ImageConvert — Chrome Extension 설계서

## 1. 개요

브라우저 내에서 PNG, ICO, SVG, JPG 이미지 포맷을 상호 변환하는 Chrome 확장 프로그램.
**모든 처리는 클라이언트(브라우저) 내에서 완결**되며 서버 업로드 없이 동작한다.

---

## 2. 지원 변환 매트릭스

| From ↓ / To → | PNG | ICO | SVG | JPG |
|---------------|:---:|:---:|:---:|:---:|
| **PNG**       | —   | ✓   | ✓   | ✓   |
| **ICO**       | ✓   | —   | ✓   | ✓   |
| **SVG**       | ✓   | ✓   | —   | ✓   |
| **JPG**       | ✓   | ✓   | ✓   | —   |

---

## 3. 파일 구조

```
IcoConverter/
├── manifest.json         # MV3 확장 매니페스트
├── popup.html            # 팝업 UI
├── popup.css             # 스타일
├── popup.js              # 변환 로직 + ICO 인코더/디코더
├── icons/
│   ├── icon16.png        # 확장 아이콘 16×16
│   ├── icon32.png        # 확장 아이콘 32×32
│   ├── icon48.png        # 확장 아이콘 48×48
│   └── icon128.png       # 확장 아이콘 128×128
├── create_icons.html     # 아이콘 PNG 생성 유틸리티 (최초 1회 실행)
└── DESIGN.md             # 본 설계서
```

---

## 4. 기능 명세

### 4.1 파일 입력
- **드래그 & 드롭** — 드롭존에 이미지 파일 드래그
- **클릭 업로드** — 브라우저 파일 선택 다이얼로그
- **지원 확장자**: `.png`, `.ico`, `.svg`, `.jpg`, `.jpeg`
- 파일 로드 시 포맷 자동 감지 → `From` 선택자 자동 설정

### 4.2 변환 옵션
| 옵션           | 조건         | 설명                                              |
|----------------|--------------|---------------------------------------------------|
| ICO 크기 선택  | To = ICO     | 16, 32, 48, 64, 128, 256px 체크박스 (복수 선택)  |
| JPG 품질       | To = JPG     | 1~100% 슬라이더 (기본값 92%)                      |

### 4.3 미리보기
- **Input Preview**: 로드된 이미지 (체커보드 배경으로 투명도 표현)
- **Output Preview**: 변환 후 예상 결과 실시간 반영
- 이미지 해상도 및 포맷 정보 표시

### 4.4 다운로드
- 변환 완료 즉시 브라우저 다운로드 트리거
- 파일명: `{원본파일명}.{변환포맷}` (예: `icon.png` → `icon.ico`)

---

## 5. 기술 아키텍처

### 5.1 변환 파이프라인

```
입력 파일
  ↓ fileToCanvas()
Canvas (RGBA 픽셀 데이터)
  ↓ canvasTo{PNG|JPG|SVG|ICO}()
Output Blob
  ↓ downloadBlob()
파일 다운로드
```

### 5.2 포맷별 처리

#### PNG / JPG → Canvas
```
FileReader → Blob URL → <img> onload → canvas.drawImage()
```

#### SVG → Canvas
```
FileReader (text) → SVG 파싱 (width/height/viewBox 추출)
→ Blob URL → <img> onload → canvas.drawImage()
```

#### ICO → Canvas
```
FileReader (ArrayBuffer) → ICONDIR 헤더 파싱
→ 가장 큰 이미지 선택
  ├─ PNG 인코딩: Blob URL → <img> → canvas
  └─ BMP(DIB) 인코딩: 픽셀 직접 디코딩 → ImageData → canvas
```

#### Canvas → ICO (인코딩)
```
선택된 각 크기별 canvas 리사이즈
→ toDataURL('image/png') → Uint8Array
→ ICO 바이너리 수동 구성 (ICONDIR + ICONDIRENTRY × N + PNG 데이터 × N)
→ Blob 반환
```

#### Canvas → SVG
```
canvas.toDataURL('image/png')
→ <image xlink:href="{base64}"> SVG 래퍼 생성
→ Blob 반환
```

### 5.3 ICO 바이너리 포맷

```
ICONDIR (6 bytes)
  WORD  reserved  = 0
  WORD  type      = 1 (ICO)
  WORD  count     = N (이미지 수)

ICONDIRENTRY × N (각 16 bytes)
  BYTE  width         (0 = 256)
  BYTE  height        (0 = 256)
  BYTE  colorCount    = 0
  BYTE  reserved      = 0
  WORD  planes        = 1
  WORD  bitCount      = 32
  DWORD bytesInRes    (이미지 데이터 크기)
  DWORD imageOffset   (파일 시작부터의 오프셋)

이미지 데이터 × N
  PNG 바이너리 (모던 ICO는 PNG 임베드 지원)
```

### 5.4 ICO BMP 디코딩 (읽기 전용)

구형 ICO 파일의 BMP(DIB) 포맷 지원:
- `BITMAPINFOHEADER` (40 bytes) 파싱
- biHeight가 2배로 기록됨 → 실제 높이 = `|biHeight| / 2`
- 32bpp: BGRA → RGBA 변환
- 24bpp: BGR → RGB 변환 + AND 마스크 투명도 처리
- 행 데이터는 하단부터 저장 (bottom-up)

---

## 6. UI 레이아웃

```
┌──────────────────────────────────────┐
│  [아이콘]  Image Converter           │  ← 헤더
├──────────────────────────────────────┤
│  ┌────────────────────────────────┐  │
│  │  ⬆  이미지를 여기에 드롭하거나  │  │  ← 드롭존
│  │       클릭해서 파일 선택        │  │
│  │         PNG / ICO / SVG / JPG  │  │
│  └────────────────────────────────┘  │
│                                      │
│  From: [PNG ▼]   ⇄   To: [ICO ▼]   │  ← 포맷 선택 + 스왑
│                                      │
│  ── ICO 크기 ─────────────────────   │  ← 조건부 옵션
│  [✓]16  [✓]32  [✓]48  [✓]64        │
│  [✓]128  [ ]256                     │
│                                      │
│  ┌──────────────┐  ┌──────────────┐  │  ← 미리보기
│  │  Input       │  │  Output      │  │
│  │  (체커보드)   │  │  (체커보드)   │  │
│  │  320×320 px  │  │  ICO: 5 크기 │  │
│  └──────────────┘  └──────────────┘  │
│                                      │
│  [      Convert & Download      ]    │  ← 변환 버튼
│                                      │
│  ✓ Ready                             │  ← 상태 메시지
└──────────────────────────────────────┘
```

**팝업 크기**: 480×auto (최대 ~580px)

---

## 7. 브라우저 호환성

- **Chrome 88+** (Manifest V3)
- Edge, Brave, Vivaldi 등 Chromium 기반 브라우저 전반
- 별도 서버 / 네트워크 권한 불필요

---

## 8. 아이콘 설정 방법

1. `create_icons.html`을 Chrome 브라우저로 열기
2. "Download All Icons" 버튼 클릭
3. 다운로드된 4개 PNG 파일을 `icons/` 폴더에 저장
4. Chrome `chrome://extensions` → "압축해제된 확장 프로그램 로드" → 폴더 선택

---

## 9. 구현 범위 외 항목 (v1.0)

- WebP 포맷 지원 (v2 고려)
- APNG/AVIF 지원 (v2 고려)
- ICO → ICO 크기 변경 (동일 포맷 리사이즈)
- 팔레트 기반 BMP (1/4/8bpp) 디코딩
- 배치(batch) 변환
