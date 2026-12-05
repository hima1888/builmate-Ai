import { AnimatePresence, motion } from "motion/react";
import { PanelLeftOpen, SquarePen } from "lucide-react";
import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { LogoMark } from "@/components/brand/Logo";
import { CenteredSpinner } from "@/components/ui";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { applyTheme, getStoredTheme } from "@/lib/theme";
import { useAuth } from "@/features/auth/authContext";
import { useMe, useUpdateProfile } from "@/services/workspace";
import { ShellContext } from "./shellContext";
import { Sidebar } from "./Sidebar";

export function AppShell({ children }: { children: ReactNode }) {
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const navigate = useNavigate();
  const location = useLocation();
  // Separate open state per layout: docked sidebar on desktop, drawer on mobile.
  const [desktopOpen, setDesktopOpen] = useState(
    () => localStorage.getItem("bm-sidebar") !== "closed",
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const open = isDesktop ? desktopOpen : mobileOpen;
  const setOpen = (v: boolean) => {
    if (isDesktop) {
      setDesktopOpen(v);
      localStorage.setItem("bm-sidebar", v ? "open" : "closed");
    } else setMobileOpen(v);
  };

  // The theme saved on the account wins over this browser's copy.
  const { data: me } = useMe();
  const serverTheme = me?.settings.theme;
  useEffect(() => {
    if (serverTheme && serverTheme !== getStoredTheme()) applyTheme(serverTheme);
  }, [serverTheme]);

  // The name typed at sign-up lives in Supabase user metadata; copy it into the profile
  // once, while the profile still has the default name taken from the email address.
  const { user } = useAuth();
  const { mutate: updateProfile } = useUpdateProfile();
  const signupName = (user?.user_metadata?.display_name as string | undefined)?.trim();
  const profileName = me?.profile.display_name;
  const emailName = me?.email?.split("@")[0];
  useEffect(() => {
    if (signupName && profileName && profileName === emailName && signupName !== profileName) {
      updateProfile({ display_name: signupName });
    }
  }, [signupName, profileName, emailName, updateProfile]);

  // Global shortcuts: Ctrl/Cmd+Shift+O new chat, Ctrl/Cmd+B toggle sidebar.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.shiftKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        navigate("/chat");
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        if (isDesktop) {
          setDesktopOpen((o) => {
            localStorage.setItem("bm-sidebar", o ? "closed" : "open");
            return !o;
          });
        } else setMobileOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate, isDesktop]);

  const shell = useMemo(
    () => ({
      sidebarOpen: open,
      openSidebar: () => (isDesktop ? setDesktopOpen(true) : setMobileOpen(true)),
    }),
    [open, isDesktop],
  );

  return (
    <ShellContext.Provider value={shell}>
      <div className="flex h-full overflow-hidden">
        <AnimatePresence initial={false}>
          {open && (
            <>
              {!isDesktop && (
                <motion.div
                  className="fixed inset-0 z-30 bg-black/50 backdrop-blur-[1px]"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setOpen(false)}
                />
              )}
              <motion.div
                className={isDesktop ? "h-full shrink-0" : "fixed inset-y-0 left-0 z-40"}
                initial={isDesktop ? { width: 0 } : { x: -300 }}
                animate={isDesktop ? { width: 288 } : { x: 0 }}
                exit={isDesktop ? { width: 0 } : { x: -300 }}
                transition={{ type: "spring", stiffness: 380, damping: 38 }}
                style={{ overflow: "hidden" }}
              >
                <Sidebar
                  onClose={() => setOpen(false)}
                  // On mobile, close the drawer after picking or starting a chat.
                  onNavigate={() => setMobileOpen(false)}
                />
              </motion.div>
            </>
          )}
        </AnimatePresence>

        <main className="relative flex min-w-0 flex-1 flex-col">
          {!open && (
            <div className="absolute top-2.5 left-3 z-20 flex items-center gap-1 rounded-xl bg-ink-950/80 p-0.5 backdrop-blur">
              <button
                onClick={() => setOpen(true)}
                className="rounded-lg p-2 text-ink-400 transition hover:bg-ink-800 hover:text-ink-50"
                aria-label="Open sidebar"
                title="Open sidebar (Ctrl+B)"
              >
                <PanelLeftOpen className="size-[18px]" />
              </button>
              <button
                onClick={() => navigate("/chat")}
                className="rounded-lg p-2 text-ink-400 transition hover:bg-ink-800 hover:text-ink-50"
                aria-label="New chat"
                title="New chat (Ctrl+Shift+O)"
              >
                <SquarePen className="size-[18px]" />
              </button>
              <LogoMark className="mr-1 ml-1 size-7" />
            </div>
          )}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              // Fade between sections; chats within /chat swap without a transition.
              key={location.pathname.split("/")[1]}
              className="flex min-h-0 flex-1 flex-col"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
            >
              <Suspense fallback={<CenteredSpinner />}>{children}</Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </ShellContext.Provider>
  );
}
