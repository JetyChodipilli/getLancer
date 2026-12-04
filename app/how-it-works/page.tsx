import Link from 'next/link';

export default function HowItWorks() {
  return (
    <main id="main" className="wrap prose">
      <header className="intro">
        <p className="eyebrow">How getLancer works</p>
        <h1>Find the work. Meet the builder.</h1>
        <p>Start with software that solves a problem like yours. See who built it and how they can help.</p>
      </header>
      <section aria-labelledby="client-steps">
        <h2 id="client-steps">Find a builder in three steps</h2>
        <ol className="steps">
          <li><h3>Find a similar project</h3><p>Search by business need or technology. Filter by availability and demo links.</p><Link href="/#project-collection">Explore projects</Link></li>
          <li><h3>Check the proof</h3><p>Open a project to see its demo, screenshots and what the builder contributed.</p><a href="#project-proof">What to look for in a project</a></li>
          <li><h3>Contact the builder</h3><p>Send a short brief from the project page and confirm your email so the builder receives it.</p><a href="#inquiry-next">What happens after you send an inquiry</a></li>
        </ol>
      </section>
      <section aria-labelledby="project-proof">
        <h2 id="project-proof">Look for relevant proof</h2>
        <p>Check what the software does, how it works, and which parts the builder delivered. A demo reachability check tells you whether the link could be reached when it was checked.</p>
      </section>
      <section aria-labelledby="inquiry-next">
        <h2 id="inquiry-next">Agree on the work together</h2>
        <p>Confirm your email, then discuss scope with the builder. Once you have agreed to work together, use Delivery &amp; payments to record terms and milestones. Provider payments are available when enabled. Review each deliverable before accepting and paying for it.</p>
        <Link href="/workspace/delivery">Open Delivery &amp; payments</Link>
      </section>
      <section aria-labelledby="builder-start">
        <h2 id="builder-start">Showcase your work</h2>
        <p>Complete your builder profile, then draft a showcase with proof and your contribution. Approved builders receive three free regular-project slots and three free college-project slots.</p>
        <Link href="/workspace?tab=showcases" className="button primary">Open the builder workspace</Link>{' '}
        <Link href="/signup">Create an account</Link>
      </section>
    </main>
  );
}
