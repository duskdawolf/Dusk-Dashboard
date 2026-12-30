import { ArrowUp } from "lucide-react";
import { APP_VERSION } from "@/lib/app-version";

export function Footer() {
  return (
    <footer className="site-footer">
      <div>
        <span>
          © {new Date().getFullYear()} Dusk Induskries <small>{APP_VERSION}</small>
        </span>
        <a href="#top">
          Back to top <ArrowUp size={16} aria-hidden />
        </a>
      </div>
    </footer>
  );
}
