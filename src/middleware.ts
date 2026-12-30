import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list: { name: string; value: string; options: CookieOptions }[]) => {
          list.forEach(({ name, value }) => req.cookies.set(name, value));
          res = NextResponse.next({ request: req });
          list.forEach(({ name, value, options }) =>
            res.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const { data } = await supabase.auth.getUser();
  const path = req.nextUrl.pathname;
  const open =
    path.startsWith("/login") ||
    path.startsWith("/auth") ||
    path.startsWith("/api/cron") ||
    path.startsWith("/api/keepalive") ||
    path.startsWith("/api/access/decide") ||
    path.startsWith("/manifest") ||
    path.startsWith("/sw.js") ||
    path.startsWith("/offline.html") ||
    path.startsWith("/icons") ||
    path.startsWith("/models") ||
    path.startsWith("/ort");

  // The public landing page is shown to signed-out visitors unless SHOW_LANDING_PAGE=false
  const landing = path === "/" && (process.env.SHOW_LANDING_PAGE ?? "").toLowerCase() !== "false";

  if (!data.user && !open && !landing) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", path + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
