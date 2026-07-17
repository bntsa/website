import styles from "./landing.module.css";
import SurfaceHero from "./SurfaceHero";
import OceanSection from "./OceanSection";
import Seafloor from "./Seafloor";

export default function Landing({ className }: { className?: string }) {
  return (
    <main className={className ? `${styles.root} ${className}` : styles.root}>
      <SurfaceHero />
      <OceanSection />
      <Seafloor />
    </main>
  );
}
