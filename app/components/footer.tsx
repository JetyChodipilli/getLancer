import Link from 'next/link';
import Brand from './brand';
import './footer.css';

export default function Footer({ preview = false }: { preview?: boolean }) {
  const workspace = preview ? '/preview/workspace' : '/workspace';
  const business = preview ? '/preview/business' : '/workspace/business';
  const sections = [
    {
      id: 'footer-discover',
      title: 'Discover',
      links: [
        ['Explore projects', '/'],
        ['Free components', '/components'],
        ['College projects', '/college-projects'],
        ['Backend labs', '/labs'],
        ['IoT simulation', '/labs/iot'],
        ['Framework previews', '/components/frameworks'],
        ['Source templates', '/templates'],
        ['Teams & studios', '/teams'],
      ],
    },
    {
      id: 'footer-work',
      title: 'Workspace',
      links: [
        ['Personal workspace', workspace],
        ['Business hiring', business],
        ['Saved projects', '/saved'],
      ],
    },
    {
      id: 'footer-help',
      title: 'Help & policies',
      links: [
        ['Report a concern', '/report'],
        ['Terms of use', '/policies#terms'],
        ['Privacy policy', '/policies#privacy'],
      ],
    },
  ];

  return (
    <footer className="footer site-footer paper-footer">
      <div className="footer-content">
        <div className="footer-brand-links">
          <Link prefetch={false} href="/" aria-label="getLancer home"><Brand /></Link>
          <Link prefetch={false} className="footer-guide" href="/how-it-works">How it works</Link>
        </div>
        {sections.map(({ id, title, links }) => (
          <nav key={id} aria-labelledby={id}>
            <h2 id={id}>{title}</h2>
            <ul className="footer-links">
              {links.map(([label, href]) => (
                <li key={label}>
                  {href.startsWith('/policies#')
                    ? <a href={href}>{label}</a>
                    : <Link prefetch={false} href={href}>{label}</Link>}
                </li>
              ))}
            </ul>
          </nav>
        ))}
        <small className="footer-copyright">© {new Date().getFullYear()} getLancer</small>
      </div>
    </footer>
  );
}
