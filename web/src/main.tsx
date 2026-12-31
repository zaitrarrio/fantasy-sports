import "@fontsource/anton/latin-400.css";
import "@fontsource-variable/inter/wght.css";
import "./styles.css";
import { createRoot } from "react-dom/client";
import App from "./App";

const root = createRoot(document.getElementById("root")!);
if (location.hash === "#motion")
  void import("./MotionReview").then(({ default: Review }) =>
    root.render(<Review />),
  );
else root.render(<App />);
