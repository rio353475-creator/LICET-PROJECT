import { Ic, type IcName } from "./Ic";
import { useEffect, useState } from "react";

export function TopBar() {
  const [now, setNow] = useState(() => new Date());
  const [temp, setTemp] = useState<number | null>(null);
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15000);
    fetch("https://api.open-meteo.com/v1/forecast?latitude=13.08&longitude=80.27&current=temperature_2m")
      .then((r) => r.json())
      .then((d) => setTemp(Math.round(d.current.temperature_2m)))
      .catch(() => {});
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="hidden md:flex items-center gap-4 rounded-full border app-divider px-4 py-1.5 text-xs">
      {Number.isFinite(temp) && <span className="whitespace-nowrap">☀️ {temp}°C Chennai</span>}
      <Ic n="clock" />
      <span className="whitespace-nowrap tabular-nums">
        <b className="block text-sm">{now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}</b>
        {now.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
      </span>
    </div>
  );
}
