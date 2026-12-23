import { cx } from "../theme";
import { area, spot } from "./land";
import { CHOICES, saveSettings, useSettings } from "./choices";

const DEFAULTS = { unit: CHOICES.unit[0], coords: CHOICES.coords[0] };

// Every option is written as what you'd get, so there is nothing to explain
function Setting({ name, title, note, value, show, options = CHOICES[name] }) {
  return (
    <fieldset className="grid grid-cols-[minmax(0,260px)_minmax(0,1fr)] gap-x-12 gap-y-4 border-t border-hair py-8 max-xl:grid-cols-1">
      <legend className="sr-only">{title}</legend>
      <div>
        <p aria-hidden="true" className="text-[16px]">{title}</p>
        <p className="mt-1 text-[13px] leading-[1.6] text-muted">{note}</p>
      </div>
      <div className="flex flex-wrap gap-x-10 gap-y-3">
        {options.map((choice) => (
          <label
            key={choice}
            className={cx(
              "relative flex min-h-9 cursor-pointer items-center rounded-sm pl-4 text-[22px] leading-tight font-light tracking-[-0.02em] tabular-nums transition-colors duration-160 max-md:text-[19px]",
              "before:absolute before:top-1/2 before:left-0 before:h-5 before:w-0.5 before:-translate-y-1/2 before:rounded-[2px] before:bg-fg before:transition-[scale] before:duration-380 before:ease-brand",
              "has-focus-visible:outline-[1.5px] has-focus-visible:outline-offset-4 has-focus-visible:outline-fg",
              choice === value ? "text-fg" : "text-muted before:scale-y-0 hover:text-fg",
            )}
          >
            <input type="radio" name={name} checked={choice === value} onChange={() => saveSettings({ [name]: choice })} className="sr-only" />
            {show(choice)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function Settings({ presets }) {
  const settings = useSettings();
  const first = presets.find((p) => p.id === settings.event) ?? presets[0];
  const changed = first !== presets[0] || Object.keys(DEFAULTS).some((key) => settings[key] !== DEFAULTS[key]);

  return (
    <div className="mx-auto max-w-[1480px] px-8 py-7 max-lg:px-5 max-lg:pt-20">
      <header className="flex min-h-[62px] items-start justify-between gap-8">
        <div>
          <h1 className="text-[26px] leading-tight font-light tracking-[-0.025em] max-md:text-[22px]">Settings</h1>
          <p className="mt-1.5 text-muted">Saved in this browser as you change them.</p>
        </div>
        {changed && (
          <button type="button" onClick={() => saveSettings({ ...DEFAULTS, event: null })} className="h-10 flex-none cursor-pointer text-muted transition-colors duration-160 hover:text-fg">
            Reset
          </button>
        )}
      </header>
      <div className="mt-10 border-b border-hair">
        <Setting name="unit" title="Areas" note="On every page and in reports. These are all the same area." value={settings.unit} show={(unit) => area(1, { unit, whole: true })} />
        <Setting name="coords" title="Coordinates" note="On the map and in reports. Both are the same place." value={settings.coords} show={(coords) => spot(first.center, coords)} />
        <Setting name="event" title="First event" note="The one that’s open when you start the dashboard." value={first.id} options={presets.map((p) => p.id)} show={(id) => presets.find((p) => p.id === id).name} />
      </div>
    </div>
  );
}
