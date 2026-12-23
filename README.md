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
