import React, { useEffect, useState } from "react";
import {
  AbsoluteFill,
  Sequence,
  continueRender,
  delayRender,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { FONT, FONT_CSS, MONO, T } from "./theme";

// Template draft: one chapter (2. 자료 준비) shown as chapter card → scene → role card.
// Content comes from docs/TEAM-SETUP.md and docs/problem.md; the chunk example is hypothetical.
const CH = {
  no: "02",
  eyebrow: "DATA PREPARATION",
  owners: ["이정은", "양석호"],
};

export const SAMPLE_FRAMES = 510; // 3 screens x 170 frames @30fps

const useFonts = () => {
  const [handle] = useState(() => delayRender("Loading template fonts"));
  useEffect(() => {
    const loads = FONT_CSS.map(
      (href) =>
        new Promise<void>((resolve) => {
          if (document.querySelector(`link[href="${href}"]`)) return resolve();
          const l = document.createElement("link");
          l.rel = "stylesheet";
          l.href = href;
          l.onload = () => resolve();
          l.onerror = () => resolve(); // fall back to system fonts
          document.head.appendChild(l);
        }),
    );
    Promise.all(loads)
      .then(() =>
        Promise.all([
          document.fonts.load(`800 40px "Pretendard"`, "가나다"),
          document.fonts.load(`500 40px "Pretendard"`, "가나다"),
          document.fonts.load(`500 20px "JetBrains Mono"`, "DATA 02"),
        ]),
      )
      .finally(() => continueRender(handle));
  }, [handle]);
};

const useIn = (delay: number) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: f - delay, fps, config: { damping: 200 } });
};

const useScreenFade = (frames: number) => {
  const f = useCurrentFrame();
  return Math.min(
    interpolate(f, [0, 10], [0, 1], { extrapolateRight: "clamp" }),
    interpolate(f, [frames - 10, frames], [1, 0], { extrapolateLeft: "clamp" }),
  );
};

const Pill: React.FC<{ children: React.ReactNode; color?: string; size?: number }> = ({
  children,
  color = T.text,
  size = 32,
}) => (
  <div
    style={{
      border: `2px solid ${T.line}`,
      background: T.surface,
      borderRadius: 999,
      padding: `${size * 0.32}px ${size * 0.95}px`,
      fontSize: size,
      fontWeight: 600,
      color,
      whiteSpace: "nowrap",
    }}
  >
    {children}
  </div>
);

/** Fixed on every screen: who should watch this part. */
const OwnerBar: React.FC<{ showEyebrow: boolean }> = ({ showEyebrow }) => {
  const v = useIn(4);
  return (
    <div
      style={{
        position: "absolute",
        left: 72,
        right: 72,
        top: 48,
        display: "flex",
        alignItems: "center",
        opacity: v,
      }}
    >
      {showEyebrow && (
        <div style={{ fontFamily: MONO, fontSize: 26, letterSpacing: "0.14em", color: T.muted }}>
          <span style={{ color: T.accent, fontWeight: 700, marginRight: 22 }}>{CH.no}</span>
          {CH.eyebrow}
        </div>
      )}
      <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 14 }}>
        <span style={{ fontSize: 22, fontWeight: 600, color: T.muted, marginRight: 6 }}>
          참고 담당
        </span>
        {CH.owners.map((o) => (
          <Pill key={o} color={T.accent} size={26}>
            {o}
          </Pill>
        ))}
      </div>
    </div>
  );
};

// ------------------------------------------------------------------ 1. chapter card

const ChapterCard: React.FC<{ frames: number }> = ({ frames }) => {
  const opacity = useScreenFade(frames);
  const a = useIn(6);
  const b = useIn(14);
  const chips = ["출처·조건 태그", "같은 본문, 다른 출처", "버전 기록"];
  return (
    <AbsoluteFill style={{ opacity }}>
      <OwnerBar showEyebrow={false} />
      <AbsoluteFill style={{ justifyContent: "center", padding: "0 72px" }}>
        <div style={{ opacity: a, transform: `translateY(${(1 - a) * 20}px)` }}>
          <div style={{ fontFamily: MONO, fontSize: 30, letterSpacing: "0.14em", color: T.muted }}>
            <span style={{ color: T.accent, fontWeight: 700, fontSize: 44, marginRight: 30 }}>{CH.no}</span>
            {CH.eyebrow}
          </div>
        </div>
        <div
          style={{
            opacity: b,
            transform: `translateY(${(1 - b) * 28}px)`,
            fontSize: 118,
            fontWeight: 800,
            letterSpacing: -3,
            color: T.text,
            marginTop: 26,
            lineHeight: 1.15,
          }}
        >
          조건을 지키며 자르는 일, <span style={{ color: T.accent }}>청킹</span>
        </div>
        <div style={{ display: "flex", gap: 22, marginTop: 60 }}>
          {chips.map((c, i) => (
            <ChipIn key={c} delay={26 + i * 6}>
              {c}
            </ChipIn>
          ))}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const ChipIn: React.FC<{ delay: number; children: React.ReactNode }> = ({ delay, children }) => {
  const v = useIn(delay);
  return (
    <div style={{ opacity: v, transform: `scale(${0.9 + 0.1 * v})` }}>
      <Pill>{children}</Pill>
    </div>
  );
};

// ------------------------------------------------------------------ 2. scene frame

const ChunkCard: React.FC<{ id: string; district: string; x: number; lit: number }> = ({ id, district, x, lit }) => (
  <div
    style={{
      position: "absolute",
      top: 0,
      left: x,
      width: 560,
      background: T.surface,
      border: `2px solid ${T.line}`,
      borderRadius: 22,
      padding: "26px 32px",
    }}
  >
    <div style={{ fontFamily: MONO, fontSize: 22, color: T.muted }}>{id}</div>
    <div style={{ fontSize: 36, fontWeight: 700, color: T.text, marginTop: 10 }}>배출은 규칙 A를 따릅니다</div>
    <div style={{ display: "flex", gap: 12, marginTop: 22 }}>
      <div
        style={{
          borderRadius: 999,
          padding: "6px 18px",
          fontSize: 24,
          fontWeight: 700,
          border: `2px solid ${lit > 0.5 ? T.accent : T.line}`,
          background: lit > 0.5 ? T.accentSoft : "transparent",
          color: lit > 0.5 ? T.accent : T.text,
        }}
      >
        {district}
      </div>
      <div style={{ borderRadius: 999, padding: "6px 18px", fontSize: 24, border: `2px solid ${T.line}`, color: T.muted }}>
        원문 위치 3절
      </div>
      <div style={{ borderRadius: 999, padding: "6px 18px", fontSize: 24, border: `2px solid ${T.line}`, color: T.muted, fontFamily: MONO }}>
        v1
      </div>
    </div>
  </div>
);

const SceneFrame: React.FC<{ frames: number }> = ({ frames }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const opacity = useScreenFade(frames);
  const t = f / fps;
  // 0.4-1.6s: cards slide toward each other (as if merging) · 1.9s: district tags light up
  // 2.6-3.4s: cards spring back apart, verdict appears
  const toward = interpolate(t, [0.4, 1.6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const back = spring({ frame: f - Math.round(2.6 * fps), fps, config: { damping: 14, mass: 0.8 } });
  const gap = 140 - 130 * toward + 130 * back; // px between cards
  const lit = interpolate(t, [1.8, 2.1], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const verdict = spring({ frame: f - Math.round(3.0 * fps), fps, config: { damping: 200 } });
  const step = t < 1.8 ? 2 : t < 2.6 ? 3 : 4;
  const captions: Record<number, string> = {
    2: "두 자치구 원문에 같은 문장이 있습니다. 본문만 보면 하나로 합쳐도 될 것 같습니다.",
    3: "하지만 두 청크는 적용 지역 태그가 다릅니다.",
    4: "본문이 같아도 출처와 지역 조건이 다르면 따로 보존합니다.",
  };
  const stageW = 1776;
  const left = (stageW - (560 * 2 + gap)) / 2;
  return (
    <AbsoluteFill style={{ opacity }}>
      <OwnerBar showEyebrow />
      <div style={{ position: "absolute", left: 72, top: 128, fontSize: 56, fontWeight: 800, color: T.text, letterSpacing: -1 }}>
        같은 본문도 출처가 다르면 <span style={{ color: T.accent }}>따로 남긴다</span>
      </div>
      <div style={{ position: "absolute", left: 72, top: 214, display: "flex", gap: 12 }}>
        <Pill size={22} color={T.muted}>가상 예시</Pill>
        <Pill size={22} color={T.muted}>설계 기준 · 구현 전</Pill>
      </div>
      <div
        style={{
          position: "absolute",
          left: 72,
          right: 72,
          top: 318,
          height: 480,
          border: `2px solid ${T.line}`,
          borderRadius: 28,
        }}
      >
        <div style={{ position: "absolute", left: 0, right: 0, top: 110 }}>
          <ChunkCard id="chunk-sdm-07" district="서대문구" x={left} lit={lit} />
          <ChunkCard id="chunk-sp-07" district="송파구" x={left + 560 + gap} lit={lit} />
        </div>
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 380,
            textAlign: "center",
            fontSize: 34,
            fontWeight: 700,
            color: T.accent,
            opacity: verdict,
            transform: `translateY(${(1 - verdict) * 12}px)`,
          }}
        >
          본문 해시가 같아도 합치지 않음
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: 72,
          right: 72,
          top: 838,
          borderLeft: `6px solid ${T.accent}`,
          background: T.surface,
          borderRadius: "0 16px 16px 0",
          padding: "20px 30px",
        }}
      >
        <div style={{ fontFamily: MONO, fontSize: 22, letterSpacing: "0.1em", color: T.muted }}>STEP {step} / 4</div>
        <div style={{ fontSize: 34, color: T.text, marginTop: 6, wordBreak: "keep-all" }}>{captions[step]}</div>
      </div>
      <div style={{ position: "absolute", left: 72, bottom: 36, fontFamily: MONO, fontSize: 20, color: T.muted }}>
        근거: docs/TEAM-SETUP.md · 자료와 기록
      </div>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ 3. role card

const ROLE_ROWS: Array<[string, string]> = [
  ["받는 것", "분리의 정석 공통 품목 안내, 자치구 공식 원문, getSpot 장소 자료"],
  ["넘기는 것", "식별자·본문·원문 위치·출처·적용 지역과 조건·버전이 붙은 청크와 색인"],
  ["지킬 경계", "같은 본문도 출처·지역 조건이 다르면 연결을 보존하고, 표·각주·예외를 남긴다"],
  ["관련 지표", "Hit@5 · 청킹이 바뀌면 허용 근거 매핑을 다시 맞춘다"],
];

const RoleCard: React.FC<{ frames: number }> = ({ frames }) => {
  const opacity = useScreenFade(frames);
  const head = useIn(4);
  return (
    <AbsoluteFill style={{ opacity }}>
      <OwnerBar showEyebrow />
      <div style={{ position: "absolute", left: 72, top: 150, opacity: head }}>
        <div style={{ fontSize: 80, fontWeight: 800, color: T.text, letterSpacing: -2 }}>
          역할 카드, <span style={{ color: T.accent }}>자료 준비</span>
        </div>
      </div>
      <div style={{ position: "absolute", left: 72, right: 72, top: 310, display: "grid", gap: 18 }}>
        {ROLE_ROWS.map(([k, v], i) => (
          <RoleRow key={k} delay={12 + i * 8} label={k} text={v} />
        ))}
      </div>
      <div style={{ position: "absolute", left: 72, bottom: 36, fontFamily: MONO, fontSize: 20, color: T.muted }}>
        근거: ROADMAP.md 업무 분담 · docs/TEAM-SETUP.md 공동 입출력 · docs/problem.md
      </div>
    </AbsoluteFill>
  );
};

const RoleRow: React.FC<{ delay: number; label: string; text: string }> = ({ delay, label, text }) => {
  const v = useIn(delay);
  return (
    <div
      style={{
        opacity: v,
        transform: `translateX(${(1 - v) * 30}px)`,
        display: "grid",
        gridTemplateColumns: "240px 1fr",
        alignItems: "center",
        background: T.surface,
        border: `2px solid ${T.line}`,
        borderRadius: 20,
        padding: "26px 34px",
      }}
    >
      <div style={{ fontSize: 28, fontWeight: 700, color: T.accent }}>{label}</div>
      <div style={{ fontSize: 34, color: T.text, wordBreak: "keep-all", lineHeight: 1.4 }}>{text}</div>
    </div>
  );
};

// ------------------------------------------------------------------ root

export const TemplateSample: React.FC = () => {
  useFonts();
  return (
    <AbsoluteFill style={{ background: T.bg, fontFamily: FONT, color: T.text }}>
      <Sequence from={0} durationInFrames={170} name="chapter-card">
        <ChapterCard frames={170} />
      </Sequence>
      <Sequence from={170} durationInFrames={170} name="scene">
        <SceneFrame frames={170} />
      </Sequence>
      <Sequence from={340} durationInFrames={170} name="role-card">
        <RoleCard frames={170} />
      </Sequence>
    </AbsoluteFill>
  );
};
