# knowledgeQuizAppWeb

Flutter 기반 Knowledge Quiz App을 React(Web)로 이전하기 위한 웹 프로젝트입니다.

## 시작

```bash
cd knowledgeQuizAppWeb
cp .env.example .env
npm install
npm run dev
```

## 현재 포함 범위

- React + TypeScript + Vite 기본 구성
- Flutter 공통 색상값 기반 디자인 토큰(`src/styles/tokens.css`)
- `DNFBitBitv2` 폰트 적용(`public/fonts`)
- 재연결/메시지 큐/상태 동기화 요청을 포함한 WebSocket 기본 클라이언트
- 멀티 로비 핵심 API 연동
  - 방 생성: `POST /rooms`
  - 방 참가: `POST /rooms/join`
  - 대기 유저 조회: `GET /rooms/{room_id}/users/waiting`

## 다음 구현 대상

- 로비 WebSocket 이벤트(`joined`, `left`, `host_changed`) 기반 자동 갱신
- 게임 플레이 화면 상태머신 이식
