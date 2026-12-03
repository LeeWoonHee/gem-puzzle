import { defineConfig } from '@apps-in-toss/web-framework/config';

export default defineConfig({
  appName: 'gem-puzzle',
  permissions: [],
  webBundleDir: 'dist',
  webView: {
    // iOS 화면 가장자리 스와이프로 뒤로 가기(앱 종료)가 되면 가장자리 칸을 누를 때 실수로 나갈 수 있다
    allowsBackForwardNavigationGestures: false,
    // 화면 끝을 당겼을 때 늘어났다 돌아오는 효과를 끈다(게임 화면이 흔들려 보이지 않게)
    bounces: false,
    overScrollMode: 'never',
  },
});
