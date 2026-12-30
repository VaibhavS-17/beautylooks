import Link from 'next/link';
import Image from 'next/image';

export default function Footer({ categories = [] }: { categories?: { id: string, name: string, slug: string }[] }) {
  return (
    <footer className="bg-brand-dark pt-16 pb-8 border-t border-brand-dark">
      <div className="max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-12">
          
          <div className="space-y-4">
            <Link href="/" className="inline-flex items-center gap-3.5 group focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm">
              <div className="relative h-12 w-12 rounded-full overflow-hidden border border-accent/40 shadow-md shrink-0 bg-black transition-transform duration-300 group-hover:scale-105">
                <Image
                  src="/images/brand/logo.png"
                  alt="Beauty Looks Mumbai"
                  fill
                  sizes="48px"
                  className="object-contain p-0.5"
                />
              </div>
              <div className="flex flex-col">
                <span className="font-display text-xl font-semibold tracking-wide text-white group-hover:text-accent transition-colors">
                  Beauty Looks
                </span>
                <span className="text-[10px] uppercase tracking-[0.25em] text-accent font-bold">
                  Mumbai
                </span>
              </div>
            </Link>
            <p className="text-primary/70 text-sm mt-4">
              Simple • Genuine • Affordable. Your trusted destination for premium beauty and cosmetics in Mumbai.
            </p>
          </div>

          <div>
            <h4 className="font-semibold text-primary uppercase tracking-widest text-xs mb-6">Shop</h4>
            <ul className="space-y-4">
              <li><Link href="/products" className="text-primary/70 hover:text-accent text-sm transition-colors">All Products</Link></li>
              <li><Link href="/categories" className="text-primary/70 hover:text-accent text-sm transition-colors">Categories</Link></li>
              <li><Link href="/brands" className="text-primary/70 hover:text-accent text-sm transition-colors">Brands</Link></li>
              <li><Link href="/skin-type" className="text-primary/70 hover:text-accent text-sm transition-colors">Shop by Skin Type</Link></li>
              {categories.slice(0, 3).map((c: { id: string, name: string, slug: string }) => (
                <li key={c.id}><Link href={`/categories/${c.slug}`} className="text-primary/70 hover:text-accent text-sm transition-colors">{c.name}</Link></li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-primary uppercase tracking-widest text-xs mb-6">Support</h4>
            <ul className="space-y-4">
              <li><Link href="/contact" className="text-primary/70 hover:text-accent text-sm transition-colors">Contact Us</Link></li>
              <li><Link href="/faq" className="text-primary/70 hover:text-accent text-sm transition-colors">FAQ</Link></li>
              <li><Link href="/shipping" className="text-primary/70 hover:text-accent text-sm transition-colors">Shipping Policy</Link></li>
              <li><Link href="/returns" className="text-primary/70 hover:text-accent text-sm transition-colors">Returns</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-primary uppercase tracking-widest text-xs mb-6">Newsletter</h4>
            <p className="text-primary/70 text-sm mb-4">Subscribe to receive updates, access to exclusive deals, and more.</p>
            <form className="flex space-x-2">
              <input 
                type="email" 
                placeholder="Enter your email" 
                className="flex-1 bg-brand-dark border border-primary/20 px-4 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-accent text-primary placeholder:text-primary/50"
                required
                suppressHydrationWarning
              />
              <button 
                type="submit" 
                className="bg-accent text-brand-dark px-4 py-2 text-xs font-semibold uppercase tracking-widest hover:bg-accent-light transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-brand-dark"
                suppressHydrationWarning
              >
                Join
              </button>
            </form>
          </div>
        </div>

        <div className="pt-8 border-t border-primary/10 flex flex-col md:flex-row justify-between items-center space-y-4 md:space-y-0">
          <p className="text-primary/50 text-xs">
            &copy; {new Date().getFullYear()} Beauty Looks Mumbai. All rights reserved.
          </p>
          <div className="flex space-x-6">
            <Link href="/privacy" className="text-primary/50 hover:text-accent text-xs transition-colors">Privacy Policy</Link>
            <Link href="/terms" className="text-primary/50 hover:text-accent text-xs transition-colors">Terms of Service</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
