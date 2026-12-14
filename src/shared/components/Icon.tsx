interface IconProps {
  name: "boxes" | "calculator" | "check" | "home" | "info" | "moon" | "shield" | "sun" | "roll" | "droplet" | "orders" | "import" | "alerts" | "scan";
}

const paths: Record<IconProps["name"], string> = {
  calculator: "M6 3h12v18H6zM9 6h6v3H9zM9 12h1m4 0h1m-6 3h1m4 0h1m-6 3h1m4 0h1",
  boxes: "M4 7.5 8 5l4 2.5L8 10 4 7.5Zm8 0L16 5l4 2.5L16 10l-4-2.5ZM4 14l4-2.5 4 2.5-4 2.5L4 14Zm8 0 4-2.5 4 2.5-4 2.5-4-2.5ZM4 7.5v5L8 15m4-7.5v5L8 15m4-7.5v5l4 2.5m4-7.5v5L16 15m-4-1v5l4 2.5V15m-12-1v5l4 2.5V16.5",
  check: "m5 12 4 4L19 6",
  roll: "M5 6h14a3 3 0 0 1 0 6H5a3 3 0 0 1 0-6Zm0 0a3 3 0 0 0 0 6m14 0v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5",
  droplet: "M12 3s-6 7-6 11a6 6 0 0 0 12 0c0-4-6-11-6-11Zm-3 12a3 3 0 0 0 3 3",
  orders: "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
  import: "M5 3h10l4 4v14H5zM15 3v5h4M12 10v7m-3-3 3 3 3-3",
  alerts: "M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6Zm-2 16a2 2 0 0 0 4 0",
  scan: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M8 8h3v3H8zM15 8h1M8 15h1m5-1h2v2h-2z",
  home: "M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  info: "M12 8h.01M11 12h1v4h1M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  moon: "M20.5 14.4A7.5 7.5 0 0 1 9.6 3.5 8.5 8.5 0 1 0 20.5 14.4Z",
  shield: "M12 3 20 6v5c0 5.1-3.4 8.2-8 10-4.6-1.8-8-4.9-8-10V6z",
  sun: "M12 4V2m0 20v-2m8-8h2M2 12h2m13.7-5.7 1.4-1.4M4.9 19.1l1.4-1.4m11.4 0 1.4 1.4M4.9 4.9l1.4 1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
};

export function Icon({ name }: IconProps) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={paths[name]} />
    </svg>
  );
}
