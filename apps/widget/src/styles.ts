import type { ProjectTheme, ThemeFont } from "@openguide/db/types";

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

const FONT_STACKS: Record<ThemeFont, string> = {
  system: 'ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif',
  inter: '"Inter",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif',
  geist: '"Geist",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif',
  "dm-sans": '"DM Sans",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif',
};

function color(value: string | undefined, fallback: string): string {
  return value && HEX_COLOR.test(value) ? value : fallback;
}

export function themeStyles(theme: ProjectTheme | undefined): string {
  const t = theme ?? ({} as Partial<ProjectTheme>);
  const radius = typeof t.borderRadius === "number" && Number.isFinite(t.borderRadius) ? Math.max(0, Math.min(32, Math.round(t.borderRadius))) : 12;
  const font = t.fontFamily && t.fontFamily in FONT_STACKS ? FONT_STACKS[t.fontFamily] : FONT_STACKS.system;
  return `.og{--og-p:${color(t.primaryColor, "#10b981")};--og-a:${color(t.accentColor, "#f59e0b")};--og-bg:${color(t.backgroundColor, "#0c0f14")};--og-text:${color(t.textColor, "#f4f4f5")};--og-muted:${color(t.mutedTextColor, "#a1a1aa")};--og-r:${radius}px;--og-font:${font};}`;
}

export const BASE_CSS = `
.og{font-family:var(--og-font);color:var(--og-text);font-size:14px;line-height:1.5;text-align:left;-webkit-font-smoothing:antialiased}
.og *{box-sizing:border-box}
.og button{font:inherit;cursor:pointer;border:0;background:none;color:inherit;padding:0;margin:0}
.og button:focus-visible{outline:2px solid var(--og-a);outline-offset:2px}
.og .card{position:fixed;z-index:2147483002;width:340px;max-width:calc(100vw - 24px);padding:18px;border-radius:var(--og-r);border:1px solid rgba(255,255,255,.11);background:linear-gradient(180deg,#131820 0%,var(--og-bg) 100%);box-shadow:0 24px 64px -12px rgba(0,0,0,.7),0 0 0 1px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.07);color:var(--og-text)}
.og .card.center{left:50%;top:50%;transform:translate(-50%,-50%)}
.og .head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px}
.og .eyebrow{display:inline-flex;align-items:center;gap:7px;font-size:10.5px;font-weight:750;letter-spacing:.09em;text-transform:uppercase;color:var(--og-p);line-height:1}
.og .eyebrow i{display:block;width:6px;height:6px;border-radius:99px;background:var(--og-p);box-shadow:0 0 0 3px color-mix(in srgb,var(--og-p) 24%,transparent)}
.og .x{flex:none;width:26px;height:26px;border-radius:8px;display:grid;place-items:center;color:var(--og-muted);font-size:18px;line-height:1;transition:background .15s,color .15s}
.og .x:hover{background:rgba(255,255,255,.08);color:#fff}
.og h3{margin:0 0 7px;font-size:17px;line-height:1.3;font-weight:680;letter-spacing:-.012em;color:#fff}
.og p{margin:0 0 9px;color:#cbd5e1;font-size:13.5px;line-height:1.56}
.og p:last-child{margin-bottom:0}
.og strong{color:#fff;font-weight:650}
.og code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;padding:1px 5px;border-radius:5px;background:rgba(255,255,255,.09);color:var(--og-a)}
.og .hint{display:flex;align-items:center;gap:8px;margin-top:11px;padding:8px 10px;border-radius:9px;background:color-mix(in srgb,var(--og-a) 10%,transparent);border:1px solid color-mix(in srgb,var(--og-a) 24%,transparent);color:var(--og-a);font-size:12px;font-weight:560;line-height:1.35}
.og .hint i{flex:none;width:7px;height:7px;border-radius:99px;background:var(--og-a);animation:og-pulse 1.5s ease-in-out infinite}
@keyframes og-pulse{0%,100%{box-shadow:0 0 0 0 color-mix(in srgb,var(--og-a) 55%,transparent)}50%{box-shadow:0 0 0 5px transparent}}
.og .foot{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:16px}
.og .actions{display:flex;align-items:center;gap:12px;margin-left:auto}
.og .dots{display:flex;align-items:center;gap:5px}
.og .dots i{display:block;width:6px;height:6px;border-radius:99px;background:rgba(255,255,255,.18);transition:width .2s,background .2s}
.og .dots i.on{width:18px;background:var(--og-p)}
.og .btn{display:inline-flex;align-items:center;justify-content:center;height:36px;padding:0 15px;border-radius:calc(var(--og-r) - 4px);font-size:13px;font-weight:680;line-height:1;background:var(--og-p);color:#04130d;box-shadow:0 8px 20px -8px color-mix(in srgb,var(--og-p) 75%,transparent);transition:filter .15s,transform .15s;white-space:nowrap}
.og .btn:hover{filter:brightness(1.08)}
.og .btn:active{transform:translateY(1px)}
.og .btn.amber{background:var(--og-a);color:#1c1203}
.og .skip{font-size:12px;font-weight:560;color:var(--og-muted);transition:color .15s;white-space:nowrap}
.og .skip:hover{color:#fff}
.og .veil{position:fixed;inset:0;z-index:2147483000;background:rgba(3,7,18,.64)}
.og .block{position:fixed;z-index:2147483000}
.og .spot{position:fixed;z-index:2147483001;pointer-events:none;border-radius:10px;transition:top .16s ease,left .16s ease,width .16s ease,height .16s ease}
.og .spot.dim{box-shadow:0 0 0 2px var(--og-p),0 0 0 9999px rgba(3,7,18,.62),0 0 34px 3px color-mix(in srgb,var(--og-p) 55%,transparent)}
.og .spot.ring{box-shadow:0 0 0 2px var(--og-p),0 0 0 5px color-mix(in srgb,var(--og-p) 20%,transparent),0 0 24px 2px color-mix(in srgb,var(--og-p) 42%,transparent)}
.og .banner{position:fixed;left:0;right:0;z-index:2147483002;padding:11px 20px;background:linear-gradient(90deg,#0b1120 0%,#101827 55%,#1a1608 100%);border-top:1px solid rgba(255,255,255,.11);border-bottom:1px solid rgba(255,255,255,.11);box-shadow:0 14px 44px rgba(0,0,0,.5)}
.og .banner.top{top:0}
.og .banner.bottom{bottom:0}
.og .banner-inner{display:flex;align-items:center;justify-content:center;gap:14px;max-width:1120px;margin:0 auto;flex-wrap:wrap;text-align:center}
.og .badge{flex:none;padding:4px 8px;border-radius:99px;font-size:9.5px;font-weight:800;letter-spacing:.11em;text-transform:uppercase;line-height:1.2;color:var(--og-a);background:color-mix(in srgb,var(--og-a) 14%,transparent);border:1px solid color-mix(in srgb,var(--og-a) 34%,transparent);white-space:nowrap}
.og .banner-copy{font-size:13px;line-height:1.5;color:#cbd5e1}
.og .banner-copy strong{font-size:13.5px;color:#fff;font-weight:660;margin-right:4px}
.og .banner .x{width:24px;height:24px}
.og .check{position:fixed;right:20px;bottom:20px;z-index:2147483002;width:348px;max-width:calc(100vw - 24px);border-radius:var(--og-r);border:1px solid rgba(255,255,255,.11);background:linear-gradient(180deg,#131820 0%,var(--og-bg) 100%);box-shadow:0 26px 70px -14px rgba(0,0,0,.75),0 0 0 1px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.07);overflow:hidden;color:var(--og-text)}
.og .check-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:15px 16px 12px}
.og .check-head h3{margin:5px 0 0;font-size:16.5px}
.og .check-sub{margin:4px 0 0;font-size:12px;color:var(--og-muted)}
.og .bar{height:5px;margin-top:11px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden}
.og .bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,var(--og-p),#34d399);transition:width .25s ease}
.og .items{max-height:min(50vh,390px);overflow:auto;padding:6px 8px 8px;border-top:1px solid rgba(255,255,255,.065)}
.og .item{display:flex;gap:10px;align-items:flex-start;width:100%;padding:9px 8px;border-radius:10px;text-align:left;transition:background .15s}
.og .item:hover{background:rgba(255,255,255,.045)}
.og .tick{flex:none;width:18px;height:18px;margin-top:1px;display:grid;place-items:center;border-radius:6px;border:1.5px solid rgba(255,255,255,.26);font-size:11px;font-weight:800;line-height:1;color:#04130d;transition:background .15s,border-color .15s}
.og .item.done .tick{background:var(--og-p);border-color:var(--og-p)}
.og .it{display:block;font-size:13px;font-weight:620;line-height:1.4;color:#f1f5f9}
.og .ib{display:block;margin-top:2px;font-size:12px;line-height:1.45;color:#94a3b8}
.og .item.done .it{color:var(--og-muted);text-decoration:line-through}
.og .item.done .ib{display:none}
.og .check-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 16px;border-top:1px solid rgba(255,255,255,.065);font-size:11.5px;color:var(--og-muted)}
.og .check-foot b{color:var(--og-p);font-weight:700}
`;
