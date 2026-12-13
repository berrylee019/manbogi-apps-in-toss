/**
 * 앱인토스 인앱 광고 설정 (광고 그룹 ID를 관리하는 단일 지점)
 *
 * 앱인토스 콘솔(광고)에서 발급받은 **라이브 광고 그룹 ID**를 기본값으로 써요.
 *   배너   ait.v2.live.784a17d858644b3b
 *   전면형 ait.v2.live.58e82f5e11b94bc3
 *
 * 광고 그룹을 새로 발급받아 바꿀 때는 둘 중 하나만 하면 돼요.
 *   1) `.env.local`에 VITE_TOSS_BANNER_AD_GROUP_ID / VITE_TOSS_INTERSTITIAL_AD_GROUP_ID를 넣고 다시 빌드
 *   2) 아래 LIVE_AD_GROUP_IDS의 문자열을 콘솔에서 발급받은 ID로 교체
 *
 * 두 환경변수는 비어 있으면 아래 기본값(라이브 ID)을 그대로 써요.
 */

type AdEnv = Record<string, string | undefined>;

function readEnv(): AdEnv {
  try {
    return (import.meta as ImportMeta & { env?: AdEnv }).env ?? {};
  } catch {
    return {};
  }
}

function readValue(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

/** 앱인토스 콘솔에서 발급받은 라이브 광고 그룹 ID (기본값) */
export const LIVE_AD_GROUP_IDS = {
  banner: "ait.v2.live.784a17d858644b3b",
  interstitial: "ait.v2.live.58e82f5e11b94bc3",
} as const;

const env = readEnv();

export const AD_GROUP_IDS = {
  banner: readValue(env.VITE_TOSS_BANNER_AD_GROUP_ID) ?? LIVE_AD_GROUP_IDS.banner,
  interstitial: readValue(env.VITE_TOSS_INTERSTITIAL_AD_GROUP_ID) ?? LIVE_AD_GROUP_IDS.interstitial,
} as const;

const LIVE_AD_GROUP_PREFIX = "ait.v2.live.";

/**
 * 라이브 광고 그룹 ID 형식인지 확인해요.
 * (환경변수로 다른 값이 들어왔을 때 설정 화면에서 한 번 알려 주는 데 써요)
 */
export function isLiveAdGroupId(id: string): boolean {
  return id.startsWith(LIVE_AD_GROUP_PREFIX) && id.length > LIVE_AD_GROUP_PREFIX.length;
}

/** 전면 광고를 다시 노출하기까지의 최소 간격 — 같은 사람에게 너무 자주 보여 주지 않도록 3분 */
export const INTERSTITIAL_COOLDOWN_MS = 3 * 60 * 1000;

/** 배너를 붙인 뒤 이 시간 동안 아무 이벤트도 오지 않으면 빈 영역을 숨겨요. */
export const BANNER_RENDER_TIMEOUT_MS = 10 * 1000;

/** 광고 재고 부족 (일시적) */
export const AD_ERROR_NO_FILL = 1003;

/** 광고가 제한된 지면 (운영 정책상 송출 불가 → 광고 영역을 숨기고 다시 시도하지 않아요) */
export const AD_ERROR_LIMITED_PLACEMENT = 1005;

/** 배너 컨테이너 표준 높이 (앱인토스 가이드: 고정형 102px) */
export const BANNER_SLOT_HEIGHT = 102;

/** SDK가 던진 에러에서 앱인토스 광고 에러 코드만 뽑아요. 없으면 undefined */
export function readAdErrorCode(error: unknown): number | undefined {
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "number") return code;
  }
  return undefined;
}

/** 전면 광고 사전 안내 문구 (심사 필수) */
export const INTERSTITIAL_NOTICE = "저장하면 짧은 광고가 표시될 수 있어요.";
export const INTERSTITIAL_BADGE = "광고 안내";
