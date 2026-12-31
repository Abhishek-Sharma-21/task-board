import { Clock3, Mail, MapPin, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';

const CONTACT_DETAILS = [
  {
    title: 'Call us',
    value: '+91 6006513495',
    href: 'tel:+916006513495',
    icon: Phone,
  },
  {
    title: 'Email us',
    value: '8899303506abhi@gmail.com',
    href: 'mailto:8899303506abhi@gmail.com',
    icon: Mail,
  },
  {
    title: 'Visit us',
    value: 'Samba, Jammu and Kashmir, India',
    href: undefined,
    icon: MapPin,
  },
  {
    title: 'Business hours',
    value: 'Monday–Friday, 9:00–18:00',
    href: undefined,
    icon: Clock3,
  },
] as const;

export function ContactPage() {
  return (
    <div className="tb-contact-page">
      <header className="tb-contact-header">
        <Link to="/" className="tb-logo">
          <span className="tb-logo-mark" aria-hidden="true">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#fff"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 12l4 4 10-10" />
            </svg>
          </span>
          <span>TaskBoard</span>
        </Link>
        <nav className="tb-contact-nav" aria-label="Primary">
          <Link to="/#features" className="landing-nl">
            Features
          </Link>
          <Link to="/#workflow" className="landing-nl">
            How it works
          </Link>
          <Link to="/contact" className="landing-nl" aria-current="page">
            Contact
          </Link>
        </nav>
        <Link to="/login" className="landing-btn landing-btn-o tb-contact-signin">
          Sign in
        </Link>
      </header>

      <main className="tb-contact-main">
        <section className="tb-contact-intro" aria-labelledby="contact-title">
          <span className="landing-pill">Get in touch</span>
          <h1 id="contact-title">
            We’re here to <span>help you move work forward.</span>
          </h1>
          <p>
            Questions about TaskBoard or interested in working with us? Choose the best way to reach
            our team below.
          </p>
        </section>

        <section className="tb-contact-details" aria-label="Contact details">
          {CONTACT_DETAILS.map(({ title, value, href, icon: Icon }) => (
            <article className="tb-contact-card" key={title}>
              <span className="tb-contact-icon" aria-hidden="true">
                <Icon size={21} strokeWidth={1.8} />
              </span>
              <h2>{title}</h2>
              {href ? (
                <a href={href} className="tb-contact-value">
                  {value}
                </a>
              ) : (
                <p className="tb-contact-value">{value}</p>
              )}
            </article>
          ))}
        </section>

        <p className="tb-contact-note">We look forward to hearing from you.</p>
      </main>

      <footer className="tb-contact-footer">
        <span>© 2026 TaskBoard. All rights reserved.</span>
      </footer>
    </div>
  );
}

export default ContactPage;
