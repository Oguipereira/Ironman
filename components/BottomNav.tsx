"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconCalendar, IconChart, IconHome, IconLink, IconMoon } from "./icons";

const items = [
  { href: "/", label: "Hoje", Icon: IconHome },
  { href: "/semana", label: "Semana", Icon: IconChart },
  { href: "/descanso", label: "Descanso", Icon: IconMoon },
  { href: "/plano", label: "Plano", Icon: IconCalendar },
  { href: "/conexoes", label: "Conexões", Icon: IconLink },
];

export default function BottomNav() {
  const path = usePathname();
  if (path.startsWith("/login")) return null;
  return (
    <nav className="bottom-nav" aria-label="Navegação principal">
      {items.map(({ href, label, Icon }) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link key={href} href={href} className={active ? "nav-item active" : "nav-item"} aria-current={active ? "page" : undefined}>
            <Icon />
            <span className="sr-only">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
