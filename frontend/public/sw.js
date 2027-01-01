// 의도적으로 최소한 패스스루 서비스워커.
//
// 과거 버전은 HTML/JS를 SW 캐시에 직접 저장하고 waiting/SKIP_WAITING 상태를 관리했지만,
// 그게 실제 배포 상태와 경쟁해서 "배포가 안 됐다", "설치를 몇 번 눌러야 끝난다"는 문제를 만들었다.
// 이제 콘텐츠 신선도는 앱의 버전 프로브(index.html 엔트리 해시 비교)가 단독으로 담당하고,
// 이 SW는 다음 두 가지만 한다:
//   1. PWA 설치 가능성 유지
//   2. 과거 버전이 남긴 캐시 1회 정리 후 영구 패스스루
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key.startsWith('kok-studio-')).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
