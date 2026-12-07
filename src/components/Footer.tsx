export default function Footer() {
  return (
    <footer className="border-base-content/10 mt-8 border-t py-6 text-center">
      <p className="text-base-content/60 text-xs">
        Made by{" "}
        <a
          className="text-base-content/60 hover:text-primary underline-offset-2 transition-colors duration-150 hover:underline"
          target="_blank"
          rel="noreferrer"
          href="https://github.com/shekhawat-ajay"
        >
          Ajay Shekhawat
        </a>{" "}
        · © 2026 Drizzle
      </p>
    </footer>
  );
}
