import {
  ButtonItem,
  PanelSection,
  PanelSectionRow,
  SliderField,
  ToggleField,
} from "@decky/ui";
import { callable, definePlugin } from "@decky/api";
import { useEffect, useState } from "react";
import { FaLightbulb } from "react-icons/fa";

type Colour = { hue: number; sat: number; bright: number };
type RgbState = Colour & { enabled: boolean; presets: Colour[] };

const getState = callable<[], RgbState>("get_state");
const setEnabled = callable<[enabled: boolean], boolean>("set_enabled");
const setColour = callable<[hue: number, sat: number, bright: number], boolean>("set_colour");
const savePreset = callable<[hue: number, sat: number, bright: number], Colour[]>("save_preset");
const deletePreset = callable<[index: number], Colour[]>("delete_preset");

const MAX_PRESETS = 12;

// HSV (value 1) to RGB. The brightness is a plain linear scale: on a screen that looks about
// as dark as the dimmed LED, which the backend scales with gamma 2.
function toRgb(c: Colour): [number, number, number] {
  const h = (c.hue % 360) / 60;
  const s = c.sat / 100;
  const f = (n: number) => {
    const k = (n + h) % 6;
    return 1 - s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  const scale = c.bright / 100;
  return [f(5), f(3), f(1)].map((v) => Math.round(v * scale * 255)) as [number, number, number];
}

const css = (c: Colour) => `rgb(${toRgb(c).join(", ")})`;

const hex = (c: Colour) =>
  "#" +
  toRgb({ ...c, bright: 100 })
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("");

const same = (a: Colour, b: Colour) => a.hue === b.hue && a.sat === b.sat && a.bright === b.bright;

function Dot({ colour }: { colour: Colour }) {
  return (
    <span
      style={{
        display: "inline-block",
        width: "18px",
        height: "18px",
        borderRadius: "50%",
        background: css(colour),
        border: "1px solid #888",
        marginRight: "10px",
        verticalAlign: "middle",
      }}
    />
  );
}

function Content() {
  const [state, setLocal] = useState<RgbState | undefined>();
  const [draft, setDraft] = useState<Colour | undefined>();
  const [selected, setSelected] = useState<number | undefined>();

  useEffect(() => {
    getState().then((s) => {
      setLocal(s);
      setDraft({ hue: s.hue, sat: s.sat, bright: s.bright });
    });
  }, []);

  if (!state || !draft) {
    return (
      <PanelSection title="Ally RGB">
        <PanelSectionRow>Loading…</PanelSectionRow>
      </PanelSection>
    );
  }

  const active: Colour = { hue: state.hue, sat: state.sat, bright: state.bright };
  const dirty = !same(draft, active) || !state.enabled;
  const saved = state.presets.some((p) => same(p, draft));
  const full = state.presets.length >= MAX_PRESETS;

  // The sliders only change the draft; the rings change when the user confirms.
  const edit = (patch: Partial<Colour>) => {
    setDraft({ ...draft, ...patch });
    setSelected(undefined);
  };

  const apply = async () => {
    if (await setColour(draft.hue, draft.sat, draft.bright)) {
      setLocal({ ...state, ...draft, enabled: true });
    }
  };

  return (
    <>
      <PanelSection title="Joystick rings">
        <PanelSectionRow>
          <ToggleField
            bottomSeparator="none"
            label="Rings on"
            checked={state.enabled}
            onChange={async (enabled) => {
              if (await setEnabled(enabled)) setLocal({ ...state, enabled });
            }}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <div style={{ display: "flex", alignItems: "center", width: "100%", marginTop: "16px" }}>
            <div
              style={{
                flex: 1,
                height: "28px",
                borderRadius: "6px",
                background: css(draft),
                border: "1px solid #888",
              }}
            />
            <span style={{ marginLeft: "10px", fontSize: "12px" }}>{hex(draft)}</span>
          </div>
        </PanelSectionRow>
        <PanelSectionRow>
          <SliderField
            bottomSeparator="none"
            label="Colour"
            value={draft.hue}
            min={0}
            max={360}
            step={5}
            onChange={(hue) => edit({ hue })}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <SliderField
            bottomSeparator="none"
            label="Saturation"
            value={draft.sat}
            min={0}
            max={100}
            step={5}
            onChange={(sat) => edit({ sat })}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <SliderField
            bottomSeparator="standard"
            label="Brightness"
            value={draft.bright}
            min={5}
            max={100}
            step={5}
            onChange={(bright) => edit({ bright })}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem layout="below"
            bottomSeparator="none" disabled={!dirty} onClick={apply}>
            Apply to rings
          </ButtonItem>
        </PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem
            layout="below"
            bottomSeparator="none"
            disabled={same(draft, active)}
            onClick={() => {
              setDraft(active);
              setSelected(undefined);
            }}
          >
            Undo (back to the applied colour)
          </ButtonItem>
        </PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem
            layout="below"
            bottomSeparator="none"
            disabled={saved || full}
            onClick={async () => {
              const presets = await savePreset(draft.hue, draft.sat, draft.bright);
              setLocal({ ...state, presets });
            }}
          >
            {saved ? "Already saved" : full ? "Saved list is full" : "Save this colour"}
          </ButtonItem>
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title="Saved colours">
        {state.presets.length === 0 && <PanelSectionRow>No saved colours yet.</PanelSectionRow>}
        {state.presets.map((p, i) => (
          <PanelSectionRow key={`${p.hue}-${p.sat}-${p.bright}`}>
            <ButtonItem
              layout="below"
            bottomSeparator="none"
              onClick={() => {
                setDraft(p);
                setSelected(i);
              }}
            >
              <Dot colour={p} />
              {hex(p)} · {p.bright} %{selected === i ? "  ✓" : ""}
            </ButtonItem>
          </PanelSectionRow>
        ))}
        {selected !== undefined && state.presets[selected] && (
          <PanelSectionRow>
            <ButtonItem
              layout="below"
            bottomSeparator="none"
              onClick={async () => {
                const presets = await deletePreset(selected);
                setLocal({ ...state, presets });
                setSelected(undefined);
              }}
            >
              Delete selected colour
            </ButtonItem>
          </PanelSectionRow>
        )}
      </PanelSection>
    </>
  );
}

export default definePlugin(() => ({
  name: "Ally RGB",
  titleView: <div>Ally RGB</div>,
  content: <Content />,
  icon: <FaLightbulb />,
  onDismount() {},
}));
