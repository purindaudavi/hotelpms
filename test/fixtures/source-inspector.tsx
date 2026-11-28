import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { SourceInspector } from "@/app/source-inspector";
import { DashboardMetricCard } from "@/app/components/modules/dashboard/components/dashboard-controls";

function Metric({ title: heading, id }: { title: string; id: string }) {
  return <article style={{ margin: 20 }}><dt data-testid={id} style={{ width: 420, minHeight: 45, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
    {heading}
    <span data-testid={`${id}-icon`} style={{ display: "block", width: 32, height: 32, background: "#eee" }}><svg width="32" height="32"><path d="M4 4L25 25" stroke="black" /></svg></span>
  </dt></article>;
}

function MemberMetric(props: { title: string }) {
  return <p data-testid="member">{props.title}</p>;
}

function Wrapper({ children }: { children: React.ReactNode }) {
  return <section>{children}</section>;
}

function Creator({ title }: { title: string }) {
  return <Wrapper><p data-testid="creator">{title}</p></Wrapper>;
}

function Mixed({ label }: { label: string }) {
  return <p data-testid="mixed">Prefix {label}<span>!</span></p>;
}

function App() {
  const [phase, setPhase] = useState(false);
  (window as any).changeFixturePhase = () => setPhase((previous) => !previous);
  return <main data-testid="fixture" data-phase={phase ? "1" : "0"}>
    <Metric id="first" title="Checkouts today" />
    <Metric id="second" title="Checkouts today" />
    <MemberMetric title="Member title" />
    <Creator title="Original creator" />
    <Mixed label="Bound label" />
    <p data-testid="direct">Direct literal</p>
    <div data-testid="actual"><DashboardMetricCard title="Actual checkouts today" value={2} icon={<span>Icon</span>} /></div>
    {phase ? <Metric id="changing" title="Same title" /> : <Metric id="changing" title="Same title" />}
    <SourceInspector />
  </main>;
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);
