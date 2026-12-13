import { defineConfig } from "@apps-in-toss/web-framework/config";

/**
 * 앱인토스 SDK 3.x 설정 (appName: neighborhood-walk)
 *
 * - appName은 앱인토스 콘솔에 등록한 값과 글자 하나까지 같아야 해요.
 *   콘솔 등록 전이라 임시 값이에요. 콘솔 appName이 정해지면 이 파일의
 *   appName만 바꾸고 다시 빌드하면 돼요.
 * - 브랜드 색·아이콘은 콘솔에서 관리하고, 여기서는 primaryColor만 맞춰 둬요.
 * - webBundleDir는 Vite 빌드 결과물 폴더(dist)예요.
 */
export default defineConfig({
  appName: "neighborhood-walk",
  webBundleDir: "dist",
  webView: {
    bounces: false,
    pullToRefreshEnabled: false,
    overScrollMode: "content",
  },
  // 탭으로 오가는 앱이라 뒤로가기 버튼 없이 제목만 보여 줘요.
  navigationBar: {
    withBackButton: false,
    withHomeButton: false,
    withTitle: true,
    transparentBackground: false,
    theme: "light",
  },
  permissions: [],
  brand: {
    primaryColor: "#3182F6",
  },
});
