// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../src/App";
import { STORAGE_KEY } from "../src/state/store";
import { createInitialState } from "../src/domain/types";
import type { AppState } from "../src/domain/types";
import { INTERSTITIAL_NOTICE } from "../src/ads/adConfig";
import { addDays, dateKey, weekStartKey } from "../src/lib/date";
import { makeWalk } from "./fixtures";

const MINUTE = 60 * 1000;

function seed(partial: Partial<AppState>) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...createInitialState(), ...partial }));
}

function stored(): AppState {
  return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as AppState;
}

function runningWalk(ms: number, course = "", sensorSteps = 0): NonNullable<AppState["activeWalk"]> {
  const startedAt = Date.now() - ms;
  return {
    startedAt,
    segmentStartedAt: startedAt,
    accumulatedMs: 0,
    running: true,
    sensorSteps,
    extraSteps: 0,
    course,
  };
}

beforeEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe("오늘 산책 탭", () => {
  it("처음 열면 목표 도넛과 산책 시작 버튼이 보여요", () => {
    render(<App />);

    expect(screen.getByRole("heading", { name: "오늘도 동네 한 바퀴" })).toBeTruthy();
    expect(screen.getByText("0%", { selector: ".donut-percent" })).toBeTruthy();
    expect(screen.getByText("목표 6,000보")).toBeTruthy();
    expect(screen.getByRole("button", { name: /산책 시작/ })).toBeTruthy();
    expect(screen.getByText("오늘 기록이 아직 없어요.")).toBeTruthy();
    // 화면을 켜 둔 채로 걸어야 센서가 걸음을 센다는 안내와 아이폰 허용 안내가 보여요.
    expect(screen.getAllByText(/화면을 켜 둔/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/동작 센서 허용 창/).length).toBeGreaterThan(0);
    // 시간 추정 문구는 더 이상 쓰지 않아요.
    expect(screen.queryByText(/110보\/분/)).toBeNull();
    // 산책 중이 아니면 광고 안내는 보이지 않아요.
    expect(screen.queryByText(/광고 안내/)).toBeNull();
  });

  it("걸음수·산책을 직접 기록하면 오늘 합계와 목록에 바로 반영돼요", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /걸음수·산책 직접 기록/ }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("걸음수"), "4200");
    await user.type(within(dialog).getByLabelText("코스 메모"), "미사호수공원");
    await user.click(within(dialog).getByRole("button", { name: "4,200보 기록 저장하기" }));

    expect(screen.getByText("4,200", { selector: ".goal-amount strong" })).toBeTruthy();
    expect(screen.getByText("미사호수공원", { selector: ".record-main b" })).toBeTruthy();
    expect(screen.getByText(/✏️ 4,200보 산책을 기록했어요/)).toBeTruthy();

    await waitFor(() => expect(stored().walks).toHaveLength(1));
    const walk = stored().walks[0];
    expect(walk.steps).toBe(4200);
    expect(walk.distanceM).toBe(2940);
    expect(walk.minutes).toBe(38);
    expect(walk.source).toBe("manual");
    expect(walk.date).toBe(dateKey(new Date()));
  });

  it("시간을 비우면 걸음수로 산책 시간을 계산해요", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /걸음수·산책 직접 기록/ }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("걸음수"), "2200");
    expect(within(dialog).getByText(/2,200보는 약 20분이에요/)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "2,200보 기록 저장하기" }));

    await waitFor(() => expect(stored().walks).toHaveLength(1));
    expect(stored().walks[0].minutes).toBe(20);
  });

  it("직접 기록에서 '어제'를 고르면 어제 날짜로 남아요", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /걸음수·산책 직접 기록/ }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("걸음수"), "3100");
    await user.click(within(dialog).getByRole("button", { name: "어제" }));
    await user.click(within(dialog).getByRole("button", { name: "3,100보 기록 저장하기" }));

    await waitFor(() => expect(stored().walks).toHaveLength(1));
    expect(stored().walks[0].date).toBe(addDays(dateKey(new Date()), -1));
    // 오늘 합계에는 잡히지 않아요
    expect(screen.getByText("0", { selector: ".goal-amount strong" })).toBeTruthy();
  });

  it("목표 걸음수를 바꾸면 도넛과 저장값이 함께 바뀌어요", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "목표 변경" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "8,000보" }));
    await user.click(within(dialog).getByRole("button", { name: "8,000보로 정하기" }));

    expect(screen.getByText("목표 8,000보")).toBeTruthy();
    await waitFor(() => expect(stored().goalSteps).toBe(8000));
  });

  it("산책 시작을 누르면 타이머와 함께 기록하기 버튼·광고 안내가 나타나요", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /산책 시작/ }));

    expect(screen.getByText("산책 중")).toBeTruthy();
    expect(screen.getByRole("timer").textContent).toMatch(/^00:0\d$/);
    // 시간이 흘러도 걸음수는 센서가 센 만큼만 올라가요. (시작 직후 0보)
    const timerStats = document.querySelector(".timer-stats") as HTMLElement;
    expect(timerStats.textContent).toMatch(/걸음수\s*0/);
    const saveButton = screen.getByRole("button", { name: /산책 완료하고 저장하기/ });
    expect(within(saveButton).getByText("광고 안내")).toBeTruthy();
    expect(screen.getByText(`[광고 안내] ${INTERSTITIAL_NOTICE}`)).toBeTruthy();
    await waitFor(() => expect(stored().activeWalk?.running).toBe(true));
    expect(stored().activeWalk?.sensorSteps).toBe(0);
  });

  it("10초가 지나기 전에 저장하면 기록하지 않고 안내해요", async () => {
    const user = userEvent.setup();
    seed({ activeWalk: runningWalk(3000) });
    render(<App />);

    await user.click(screen.getByRole("button", { name: /산책 완료하고 저장하기/ }));
    expect(screen.getByText(/10초가 지나야 저장할 수 있어요/)).toBeTruthy();
    expect(stored().walks).toHaveLength(0);
    expect(stored().activeWalk).not.toBeNull();
  });

  it("실시간 산책 시간·걸음수·거리를 보여 주고 저장하면 기록이 남아요", async () => {
    const user = userEvent.setup();
    seed({ activeWalk: runningWalk(10 * MINUTE, "동네 한 바퀴", 1120) });
    render(<App />);

    expect(screen.getByRole("timer").textContent).toMatch(/^10:0\d$/);
    const timerStats = document.querySelector(".timer-stats") as HTMLElement;
    expect(timerStats.textContent).toMatch(/1,120/);
    expect(timerStats.textContent).toMatch(/0\.78/);

    await user.click(screen.getByRole("button", { name: /산책 완료하고 저장하기/ }));
    expect(screen.getByText(/산책 저장했어요/)).toBeTruthy();

    await waitFor(() => expect(stored().walks).toHaveLength(1));
    const walk = stored().walks[0];
    expect(stored().activeWalk).toBeNull();
    expect(walk.source).toBe("timer");
    expect(walk.minutes).toBe(10);
    expect(walk.course).toBe("동네 한 바퀴");
    expect(walk.steps).toBe(1120);
    expect(walk.distanceM).toBe(784);
  });

  it("가만히 있으면 시간이 지나도 걸음수가 0이에요", () => {
    seed({ activeWalk: runningWalk(10 * MINUTE, "", 0) });
    render(<App />);

    const timerStats = document.querySelector(".timer-stats") as HTMLElement;
    expect(timerStats.textContent).toMatch(/걸음수\s*0/);
    expect(timerStats.textContent).toMatch(/0\.00/);
  });

  it("일시정지하면 시간이 멈추고 다시 이어서 걸을 수 있어요", async () => {
    const user = userEvent.setup();
    seed({ activeWalk: runningWalk(5 * MINUTE) });
    render(<App />);

    await user.click(screen.getByRole("button", { name: "일시정지" }));
    expect(screen.getByText("잠시 멈춤")).toBeTruthy();
    expect(screen.getByRole("button", { name: "계속 걷기" })).toBeTruthy();
    await waitFor(() => expect(stored().activeWalk?.running).toBe(false));
    expect(stored().activeWalk?.accumulatedMs).toBeGreaterThanOrEqual(5 * MINUTE);

    await user.click(screen.getByRole("button", { name: "계속 걷기" }));
    expect(screen.getByRole("button", { name: "일시정지" })).toBeTruthy();
    await waitFor(() => expect(stored().activeWalk?.running).toBe(true));
  });

  it("걸음수를 직접 보정하면 센 걸음수가 실제 걸음수에 맞춰져요", async () => {
    const user = userEvent.setup();
    seed({ activeWalk: runningWalk(10 * MINUTE, "", 1100) });
    render(<App />);

    await user.click(screen.getByRole("button", { name: "걸음수 직접 보정" }));
    const dialog = screen.getByRole("dialog");
    const input = within(dialog).getByLabelText("실제 걸음수");
    await user.clear(input);
    await user.type(input, "1500");
    await user.click(within(dialog).getByRole("button", { name: "1,500보로 맞추기" }));

    await waitFor(() => expect(stored().activeWalk?.extraSteps).toBeGreaterThan(380));
    expect(stored().activeWalk?.extraSteps).toBeLessThan(420);
    expect(screen.getByText(/1,500보로 맞췄어요/)).toBeTruthy();
  });

  it("산책을 취소하면 저장하지 않고 타이머를 지워요", async () => {
    const user = userEvent.setup();
    seed({ activeWalk: runningWalk(5 * MINUTE) });
    render(<App />);

    await user.click(screen.getByRole("button", { name: "산책 취소" }));
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "취소하고 그만두기" }));

    expect(screen.getByRole("button", { name: /산책 시작/ })).toBeTruthy();
    await waitFor(() => expect(stored().activeWalk).toBeNull());
    expect(stored().walks).toHaveLength(0);
  });

  it("기록을 지우면 되돌리기로 되살릴 수 있어요", async () => {
    const user = userEvent.setup();
    seed({ walks: [makeWalk({ date: dateKey(new Date()), steps: 5000, course: "공원" })] });
    render(<App />);

    expect(screen.getByText("5,000", { selector: ".goal-amount strong" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /기록 삭제/ }));
    expect(screen.getByText("0", { selector: ".goal-amount strong" })).toBeTruthy();
    await waitFor(() => expect(stored().walks).toHaveLength(0));

    await user.click(screen.getByRole("button", { name: "되돌리기" }));
    expect(screen.getByText("5,000", { selector: ".goal-amount strong" })).toBeTruthy();
    await waitFor(() => expect(stored().walks).toHaveLength(1));
  });
});

describe("기록 탭", () => {
  it("이번 주·이번 달 합계와 기록 목록을 보여 줘요", async () => {
    const user = userEvent.setup();
    const today = dateKey(new Date());
    const yesterday = addDays(today, -1);
    seed({
      walks: [
        makeWalk({ date: today, steps: 5000, course: "아침 산책" }),
        makeWalk({ date: yesterday, steps: 3000 }),
      ],
    });
    // 주 시작(월요일)·월 시작일에는 '어제'가 이번 주·이번 달 밖이 돼요. 기대값도 그에 맞춰 계산해요.
    const weekStart = weekStartKey(today);
    const weeklySteps = yesterday >= weekStart ? "8,000" : "5,000";
    const monthlyWalks = yesterday.slice(0, 7) === today.slice(0, 7) ? 2 : 1;
    render(<App />);

    await user.click(screen.getByRole("button", { name: "기록" }));

    expect(screen.getByRole("heading", { name: "산책 기록" })).toBeTruthy();
    expect(screen.getByText(new RegExp(weeklySteps), { selector: ".summary-amount" })).toBeTruthy();
    expect(screen.getByText("요일별 걸음수")).toBeTruthy();
    expect(screen.getByText("아침 산책")).toBeTruthy();

    const streakLabel = screen.getByText("연속 산책일");
    const streakCard = streakLabel.closest(".summary-card") as HTMLElement;
    // 어제·오늘은 날짜가 이어지므로 주가 바뀌어도 연속 2일이에요.
    expect(within(streakCard).getByText(/2/)).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "이번 달" }));
    expect(screen.getByText(new RegExp(`이번 달 ${monthlyWalks}번 걸었고`))).toBeTruthy();
    expect(screen.getByText("아침 산책")).toBeTruthy();
  });

  it("'전체'를 고르면 지난달 기록도 보고 지울 수 있어요", async () => {
    const user = userEvent.setup();
    const oldDate = addDays(dateKey(new Date()), -40);
    seed({ walks: [makeWalk({ date: oldDate, steps: 2000, course: "지난달 산책" })] });
    render(<App />);

    await user.click(screen.getByRole("button", { name: "기록" }));
    expect(screen.queryByText("지난달 산책")).toBeNull();

    await user.click(screen.getByRole("button", { name: "전체" }));
    expect(screen.getByText("지난달 산책")).toBeTruthy();
    expect(screen.getByText(/지금까지 1번 걸었고/)).toBeTruthy();

    await user.click(screen.getByRole("button", { name: /지난달 산책 기록 삭제/ }));
    await waitFor(() => expect(stored().walks).toHaveLength(0));
  });

  it("기록이 없는 기간은 안내 문구를 보여 줘요", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "기록" }));
    expect(screen.getByText("이 기간에는 기록이 없어요.")).toBeTruthy();
  });
});

describe("배지 탭", () => {
  it("누적 걸음수 등급과 실제 기록으로 열린 배지를 보여 줘요", async () => {
    const user = userEvent.setup();
    const today = new Date();
    seed({
      walks: [
        makeWalk({
          date: dateKey(today),
          steps: 10_000,
          minutes: 90,
          startedAt: new Date(today.getFullYear(), today.getMonth(), today.getDate(), 8, 0, 0).getTime(),
        }),
      ],
    });
    render(<App />);

    await user.click(screen.getByRole("button", { name: "배지" }));

    expect(screen.getByRole("heading", { name: "산책 배지" })).toBeTruthy();
    expect(screen.getAllByText("동네 마실꾼").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/현금·쿠폰 교환은 지원하지 않고/)).toBeTruthy();

    const firstWalk = screen.getByText("첫 산책").closest("li") as HTMLElement;
    expect(within(firstWalk).getByText("달성")).toBeTruthy();
    const tenK = screen.getByText("하루 1만 보").closest("li") as HTMLElement;
    expect(within(tenK).getByText("달성")).toBeTruthy();
    const fifty = screen.getByText("누적 5만 보").closest("li") as HTMLElement;
    expect(within(fifty).queryByText("달성")).toBeNull();
    expect(within(fifty).getByText("10,000 / 50,000")).toBeTruthy();
  });
});

describe("설정 탭", () => {
  it("보폭을 바꾸면 저장되고 새 기록의 거리 계산에 쓰여요", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "설정" }));
    const strideRow = screen.getByText("보폭").closest(".setting-row") as HTMLElement;
    await user.click(within(strideRow).getByRole("button", { name: "변경" }));

    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "75cm" }));
    await user.click(within(dialog).getByRole("button", { name: "75cm로 정하기" }));

    await waitFor(() => expect(stored().strideCm).toBe(75));
    expect(screen.getByText("75cm")).toBeTruthy();
  });

  it("목표 걸음수는 3,000 ~ 20,000보 밖으로 저장되지 않아요", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "설정" }));
    const goalRow = screen.getByText("하루 목표 걸음수").closest(".setting-row") as HTMLElement;
    await user.click(within(goalRow).getByRole("button", { name: "변경" }));

    const dialog = screen.getByRole("dialog");
    const input = within(dialog).getByLabelText("하루 목표 걸음수");
    await user.clear(input);
    await user.type(input, "2500");
    const blocked = within(dialog).getByRole("button", { name: /3,000 ~ 20,000보 사이로 입력해 주세요/ }) as HTMLButtonElement;
    expect(blocked.disabled).toBe(true);

    await user.clear(input);
    await user.type(input, "12000");
    await user.click(within(dialog).getByRole("button", { name: "12,000보로 정하기" }));

    await waitFor(() => expect(stored().goalSteps).toBe(12_000));
    expect(screen.getByText("12,000보")).toBeTruthy();
  });

  it("기록 초기화는 확인 창을 거쳐 모든 기록과 설정을 처음으로 돌려요", async () => {
    const user = userEvent.setup();
    seed({
      walks: [makeWalk({ date: dateKey(new Date()), steps: 8000 })],
      goalSteps: 8000,
      strideCm: 75,
    });
    render(<App />);

    await user.click(screen.getByRole("button", { name: "설정" }));
    await user.click(screen.getByRole("button", { name: "기록 초기화" }));
    expect(screen.getByRole("alertdialog")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "모두 지우기" }));
    await waitFor(() => {
      expect(stored().walks).toHaveLength(0);
      expect(stored().goalSteps).toBe(6000);
      expect(stored().strideCm).toBe(70);
    });
    expect(screen.getByText(/기록을 모두 지웠어요/)).toBeTruthy();
  });
});

describe("앱 전체", () => {
  it("네 탭을 오가도 기록이 유지돼요", async () => {
    const user = userEvent.setup();
    seed({ walks: [makeWalk({ date: dateKey(new Date()), steps: 7000 })] });
    render(<App />);

    await user.click(screen.getByRole("button", { name: "배지" }));
    await user.click(screen.getByRole("button", { name: "설정" }));
    await user.click(screen.getByRole("button", { name: "오늘 산책" }));

    expect(screen.getByText("7,000", { selector: ".goal-amount strong" })).toBeTruthy();
    expect(stored().walks).toHaveLength(1);
  });
});
