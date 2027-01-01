# Kok Studio — n8n 컨텐츠 피드 검토 & 후속 단계 실행 서비스

외부 n8n 워크플로에서 생성된 컨텐츠 피드를 수신해 Web UI에서 검토하고, 각 피드에 대해 **저장 / 버리기 / 다음 단계 실행(복수 시 선택 실행)** 을 수행하는 서비스입니다.

> 워크플로의 생성·편집·예약·상세 관리는 외부 n8n 페이지에서 직접 수행합니다.

## 아키텍처

- **Frontend**: React 19 + Vite + TypeScript + Tailwind CSS + TanStack Query (`http://localhost:24100` → 내부 `5173`)
- **Backend**: Node.js 22 + TypeScript + Fastify + MongoDB Driver + Zod (Clean Architecture, `http://localhost:24200` → 내부 `8000`)
- **Workflow Engine**: 외부 n8n 인스턴스 연동 (`docker-compose.yml`에 포함되지 않으며, 별도 운영 중인 n8n과 API/Webhook으로 연동)
- **Database**: MongoDB 7 (`127.0.0.1:24400` 로컬 전용 바인딩 → 내부 `27017`)

## 빠른 시작 (Docker Compose)

사전에 별도 n8n 인스턴스가 실행 중이어야 합니다.

```bash
cp .env.example .env
# .env에서 외부 n8n 주소(N8N_BASE_URL, N8N_PUBLIC_URL, N8N_API_KEY)와 CALLBACK_BASE_URL을 환경에 맞게 설정
docker compose up --build -d
```

1. **n8n API Key 발급**: 운영 중인 n8n의 **Settings → n8n API**에서 API Key 발급
2. **Web UI 연동**: `http://localhost:24100/settings` 접속 → API Key 및 Public URL 저장 → **n8n 연결 테스트**
3. **n8n에서 피드 전송**: n8n 워크플로에서 `POST <CALLBACK_BASE_URL>/api/webhooks/n8n/feed` 호출
4. **피드 검토 & 다음 단계 실행**: `http://localhost:24100/` 피드에서 **저장 / 버리기 / 다음 단계 실행(복수 단계 중 선택 실행)** 수행

## 외부 n8n 연동 환경변수

`.env`에서 아래 값을 운영 중인 n8n 환경에 맞게 설정합니다.

- `N8N_BASE_URL`: 백엔드 컨테이너에서 접근 가능한 n8n 주소 (같은 호스트면 `http://host.docker.internal:5678`, 원격이면 `https://n8n.example.com`)
- `N8N_PUBLIC_URL`: 브라우저에서 n8n 에디터를 열 때 사용하는 주소 (예: `https://n8n.example.com` 또는 `http://localhost:5678`)
- `N8N_API_KEY`: n8n API Key (Web UI `/settings`에서도 저장 가능)
- `CALLBACK_BASE_URL`: n8n에서 본 백엔드로 콜백을 보낼 수 있는 주소 (같은 호스트 Docker n8n이면 `http://host.docker.internal:24200`, 원격 n8n이면 공개 백엔드 주소)

## n8n 피드 / 콜백 Webhook 규약

모든 콜백 요청에는 `X-Webhook-Secret: <WEBHOOK_SECRET>` 헤더가 필요합니다.

- **생성된 컨텐츠 피드 등록**: `POST /api/webhooks/n8n/feed` (또는 `/api/webhooks/n8n/checkpoint`)
  ```json
  {
    "source_name": "테크 뉴스",
    "project_name": "AI 주간 리포트",
    "n8n_workflow_id": "12",
    "n8n_execution_id": "{{ $execution.id }}",
    "resume_url": "",
    "artifact": {
      "content_type": "markdown",
      "title": "제목",
      "body": "- 핵심 요약 1\n- 핵심 요약 2",
      "media": [],
      "metadata": { "category": "테크 · AI", "tags": ["AI", "자동화"] }
    },
    "next_steps": [
      {
        "id": "publish-blog",
        "label": "블로그 발행",
        "description": "블로그 포맷으로 변환 후 발행",
        "webhook_url": "/webhook/publish-blog"
      },
      {
        "id": "make-sns",
        "label": "SNS 요약 생성",
        "description": "짧은 스레드 초안 생성",
        "webhook_url": "/webhook/make-sns"
      }
    ]
  }
  ```
  > `project_id` 또는 `project_name`은 선택 항목입니다. 생략하면 프로젝트가 없는 컨텐츠(미분류)로 등록되며, `project_name` 전달 시 같은 이름의 프로젝트와 자동 연결(없으면 자동 생성)됩니다. 후속 단계 실행 시에는 부모 컨텐츠의 프로젝트가 자동 상속됩니다.
  > n8n Wait 노드(Human-in-the-Loop)를 사용하는 경우 `resume_url`에 `{{ $execution.resumeUrl }}`을 전달하면 저장/버리기 시 해당 Wait 노드가 재개됩니다. `resume_url`을 비워두면 독립 피드로 등록되어 저장 시 즉시 저장함(`/saved`)으로 이동합니다.
- **최종 완료**: `POST /api/webhooks/n8n/complete`
- **오류 통지**: `POST /api/webhooks/n8n/error`

## 워크플로 실패가 '진행중'으로 남지 않게 하기

후속 단계는 백엔드가 자식 JOB을 `running`으로 만들고 n8n 콜백만 기다립니다. 워크플로가 콜백 없이 죽으면 JOB이 영구히 '진행중'으로 남기 때문에, 동봉된 템플릿은 다음 규칙으로 만들어져 있습니다.

- **실패 보고 분기**: 치명적 노드(`httpRequest`·`code`)는 `onError: continueErrorOutput` → `Collect Failure Detail` → `Has Job ID?` → `Report Failure to Kok` 순으로 `/api/webhooks/n8n/error`를 호출합니다. `job_id`가 없는 수동·예약 실행은 보고하지 않고 끝냅니다.
- **파이프라인 상세 사유 전달**: 춤 추출(`/api/video-to-vrma`)·쇼츠 리깅(`/api/shorts-rig`) 노드는 `neverError`를 켜고 `Detect Pipeline Failure` 가드로 파이프라인이 준 `detail` 원문을 Kok에 보냅니다. 가드를 통과한 응답만 다음 노드로 이어집니다.
- **춤 작업 직렬 대기**: Holobox Studio는 춤 추출을 동시 1개만 처리하고 그때 409를 돌려보냅니다. VRM 파이프라인(`:8190`)이 슬롯이 빌 때까지 **무한 대기**했다가 재시도하므로(`DANCE_QUEUE_WAIT_SEC=0` 기본, 재시도 간격 `DANCE_QUEUE_POLL_SEC` 기본 20초) 후속 단계를 연타해도 순차 처리됩니다. 숫자를 주면 그 시간까지만 기다리고 실패합니다.
- **릴스는 직링크로 전달**: `Normalize Instagram` 노드는 Apify 가 준 mp4 직링크(`videoUrl`)를 `media[].type='video'`로 보내 Kok 상세에서 자체 재생하게 합니다. 직링크가 없는 항목만 `/embed/captioned/` 임베드로 폴백하며, 직링크는 서명된 임시 주소라 만료되므로 캡션 끝에 `원본 <shortcode>` 마커를 남겨 상세가 Instagram 원문을 안내할 수 있게 합니다.
- **무한 대기 안전망**: 무한 대기여도 Studio가 자체 제한(`DANCE_CAPTURE_TIMEOUT_SEC` 기본 45분)으로 추출을 종료시키고, 파이프라인 폴링 예산(`DANCE_POLL_TIMEOUT_SEC=0` 기본=무제한)이 먼저 바닥나지 않으므로 Studio가 기록한 실패 사유(중단 시각·진행률 포함)가 Kok까지 그대로 전달됩니다. n8n HTTP 노드의 `timeout`을 0으로 두면 **n8n이 5분으로 되돌리므로** 춤 추출 노드는 `86400000`(24시간)로 둡니다.

템플릿을 고쳤을 때 배포는 n8n CLI로 합니다(import 시 자동 비활성화되므로 publish까지 묶어서 실행합니다).

```bash
docker exec n8n sh -lc 'mkdir -p /tmp/imp'
docker cp n8n/templates/. n8n:/tmp/imp/
docker exec n8n sh -lc '
  n8n import:workflow --separate --input=/tmp/imp
  rm -rf /tmp/imp
  n8n list:workflow | cut -d"|" -f1 | while read -r id; do
    n8n publish:workflow --id="$id"
  done'
```

## 로컬 개발 & 테스트

```bash
# Backend 테스트 및 빌드
cd backend
pnpm install
pnpm test
pnpm build

# Frontend 테스트 및 빌드
cd frontend
pnpm install
pnpm test
pnpm build
```
