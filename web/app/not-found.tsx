import Link from "next/link";

export default function NotFound() {
  return (
    <div className="sheet">
      <header className="mast">
        <div className="mast-top">
          <h1>
            2e3<em>grams</em>
          </h1>
          <div className="dateline">NOT FOUND</div>
        </div>
      </header>
      <main className="mid">
        <div className="cols">
          <nav className="nav">
            <div>
              <Link href="/" className="btn">
                Back to control panel
              </Link>
            </div>
          </nav>
          <div className="flex-fill">
            <p className="sec-d">Page not found.</p>
          </div>
          <aside className="wires inline" />
        </div>
      </main>
    </div>
  );
}
