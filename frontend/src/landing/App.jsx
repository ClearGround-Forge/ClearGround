import { useRef } from "react";
import Header from "./sections/Header";
import Backdrop from "./sections/Backdrop";
import Hero from "./sections/Hero";
import Say from "./sections/Say";
import Detects from "./sections/Detects";
import How from "./sections/How";
import Watch from "./sections/Watch";
import Docs from "./sections/Docs";
import End from "./sections/End";
import Footer from "./sections/Footer";

export default function App() {
  const copyRef = useRef(null);
  const sceneRef = useRef(null);

  return (
    <>
      <a href="#main" className="absolute -top-[60px] left-4 z-100 rounded-lg bg-fg px-3.5 py-2.5 text-bg focus:top-4">
        Skip to content
      </a>
      <Backdrop copyRef={copyRef} sceneRef={sceneRef} />
      <Header />
      <main id="main" className="relative z-1">
        <Hero copyRef={copyRef} sceneRef={sceneRef} />
        <Say />
        <Detects />
        <How />
        <Watch />
        <Docs />
        <End />
      </main>
      <Footer />
    </>
  );
}
