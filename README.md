# 동네산책 만보기 (neighborhood-walk)

앱인토스 비게임 **생활 > 편의 > 도구** 산책 기록 앱이에요. 휴대폰 걸음 센서 없이, 앱 안에서 산책 시간·걸음수를 기록하고 거리·칼로리를 추정하는 무료 도구예요.

- `appName`: `neighborhood-walk` (콘솔 등록 전 임시 값 — `apps-in-toss.config.ts`에서 한 줄만 바꾸면 돼요)
- 표시 이름: `동네산책 만보기`
- 프레임워크: React 19 + TypeScript + Vite 6 + `@apps-in-toss/web-framework ^3.13.0`
- 인앱결제 없음 · 모든 데이터는 기기 `localStorage`에만 저장
- 광고: 하단 배너(탭 바 위) + 산책 저장 시 전면형(3분 쿨다운, 사전 안내 문구·배지 포함)

## 화면

| 탭 | 내용 |
| --- | --- |
| 🚶 오늘 산책 | 오늘 목표 걸음수 도넛(달성률·남은 걸음·목표 변경), 오늘 총 걸음수·거리·시간·칼로리, **실시간 산책 타이머**(시작·일시정지·계속·걸음수 직접 보정·코스 메모·완료 저장), 오늘 기록 목록, `+ 걸음수·산책 직접 기록`(걸음수·시간·코스·날짜) |
| 📅 기록 | 이번 주 / 이번 달 / 전체 전환, 누적 통계(총 걸음수·거리·시간·연속 산책일), 요일별 걸음수 막대, 날짜별 기록 목록과 삭제·되돌리기 |
| 🏅 배지 | 누적 걸음수와 등급 4단계(동네 마실꾼 → 골목 탐험가 → 산책 매니아 → 동네 산책왕), 다음 등급 진행률, 실제 기록으로 열리는 배지 13종 |
| ⚙️ 설정 | 하루 목표 걸음수(3,000~20,000보), 보폭(40~100cm), 체중(30~150kg), 계산 방법·광고·데이터 안내, 기록 초기화(확인 창) |

### 실제로 동작하지 않는 요소는 넣지 않았어요

- 현금화, 포인트 출금, 기프티콘·쿠폰 교환, 토스 포인트 지급 같은 리워드 UI가 없어요.
- 등급·배지는 **앱 안 기록 기반 성취 표시**이며, 현금·쿠폰 교환은 지원하지 않는다고 배지 화면에 적어 두었어요.
- 걸음 센서·위치·카메라를 쓰지 않아요(`permissions: []`). 걸음수는 시간 기반 추정치이거나 직접 입력한 값이에요.
- 알림 신청 폼, 체험용 샘플 데이터, "준비 중" 화면이 없어요.

## 계산 방법

- 걸음수(실시간) = 경과 시간 × 평균 110보/분 + 직접 보정값
- 거리 = 걸음수 × 보폭(cm) → 저장 시점 값으로 기록에 남겨요
- 칼로리 = 걷기 강도(MET) × 3.5 × 체중(kg) ÷ 200 × 분 (분당 걸음수 100 미만 2.8 / 100~120 3.5 / 120 이상 4.3)
- 바꾼 보폭·체중은 **새로 저장하는 기록부터** 적용돼요. 이미 저장된 기록은 그때의 값으로 남아 있어요.

## 광고 설정

광고 그룹 ID는 `src/ads/adConfig.ts` 한 곳에서 관리해요. 지금은 테스트 ID로 동작해요.

```ts
TEST_AD_GROUP_IDS = { banner: "ait-ad-test-banner-id", interstitial: "ait-ad-test-interstitial-id" }
```

실제 ID로 바꿀 때는 `.env.local`에 아래를 넣거나 `adConfig.ts`의 기본값을 교체한 뒤 다시 빌드하세요.

```
VITE_TOSS_BANNER_AD_GROUP_ID=ait.v2.live....
VITE_TOSS_INTERSTITIAL_AD_GROUP_ID=ait.v2.live....
```

- 배너: 탭 바 바로 위 고정 슬롯(102px). 미지원·재고 없음(1003)·제한 지면(1005)·초기화 실패·10초 타임아웃이면 영역을 숨겨 빈 박스가 남지 않아요. 광고가 보이는지에 따라 본문 하단 여백도 자동으로 조정돼요.
- 전면: **`산책 완료하고 저장하기` 버튼에서만** 시도하며, 버튼 바로 위 문구(`[광고 안내] 저장하면 짧은 광고가 표시될 수 있어요.`)와 버튼 안 배지(`광고 안내`)를 항상 함께 보여 줘요. 3분 쿨다운, `1005`는 세션 동안 재시도 안 함, `1003`은 쿨다운 후 재시도. 광고가 실패해도 기록 저장은 그대로 진행돼요.

> 테스트 광고 ID가 들어 있는 번들은 심사에 올리면 반려돼요. 출시 전에 실제 ID로 바꿔 다시 빌드하세요.

## 명령

```bash
npm install
npm run dev        # 브라우저 개발 모드 (앱인토스 SDK 모킹)
npm test           # vitest 73개 (도메인 계산 + 화면 흐름)
npm run typecheck  # tsc --noEmit
npm run build      # vite build && ait build → neighborhood-walk.ait
npm run deploy     # ait deploy (콘솔 배포)
```

## 구조

```
src/
  domain/     types(상태·설정), walk(걸음·거리·칼로리·타이머), stats(일/주/월/연속), achievements(등급·배지)
  state/      localStorage 저장/복원 훅 (진행 중 산책도 함께 저장)
  ads/        adConfig, bannerSdk, interstitialGate, useFullScreenAd
  components/ AdBanner, Donut, NumberSheet, Sheet/ConfirmDialog, TabBar, Toast
  pages/      Today, History, Badges, Settings
test/         walk · stats · achievements · ads · app.ui
```

## 데이터·개인정보

- 산책 기록·설정·진행 중 타이머는 기기 브라우저 저장소(`neighborhood-walk:state:v1`)에만 저장되고 서버로 보내지 않아요. 앱을 지우면 함께 사라져요.
- 진행 중인 산책은 앱을 잠시 닫았다 와도 이어서 볼 수 있어요. 3시간이 넘으면 화면에서 한 번 알려 드려요.
- 권한을 요청하지 않아요(`permissions: []`).
