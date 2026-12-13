export type TabId = "today" | "history" | "badges" | "settings";

const TABS: Array<{ id: TabId; emoji: string; label: string }> = [
  { id: "today", emoji: "🚶", label: "오늘 산책" },
  { id: "history", emoji: "📅", label: "기록" },
  { id: "badges", emoji: "🏅", label: "배지" },
  { id: "settings", emoji: "⚙️", label: "설정" },
];

interface TabBarProps {
  active: TabId;
  onChange: (id: TabId) => void;
}

export function TabBar({ active, onChange }: TabBarProps) {
  return (
    <nav className="tabbar" aria-label="주요 화면">
      {TABS.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            className={`tab ${selected ? "is-active" : ""}`}
            aria-current={selected ? "page" : undefined}
            onClick={() => onChange(tab.id)}
          >
            <span className="tab-emoji" aria-hidden="true">
              {tab.emoji}
            </span>
            <span className="tab-label">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
