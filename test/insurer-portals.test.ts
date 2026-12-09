// Insurer portal registry and its pure rules: where a login form may be filled, and where a
// portal window may navigate.
import { describe, expect, it } from 'vitest';
import {
  findPortal,
  INSURER_PORTALS,
  insurerPortalSchema,
  isSignInPage,
  mayFillLogin,
  mayNavigate,
  otpSignInIdValue,
  secureUpgrade,
  usesSavedLogin,
  type InsurerPortal,
} from '../src/shared/insurers/portals';

function portal(id: string): InsurerPortal {
  const found = findPortal(id);
  if (!found) throw new Error(`no portal ${id}`);
  return found;
}

describe('the insurer portal registry', () => {
  it('lists the insurers Fiducial named, once each (Go Digit 1 December, Royal Sundaram 8 December 2026)', () => {
    expect(INSURER_PORTALS.map((p) => p.id).sort()).toEqual([
      'bajaj-allianz',
      'go-digit',
      'hdfc-ergo',
      'icici-lombard',
      'new-india',
      'niva-bupa',
      'royal-sundaram',
      'star-health',
      'tata-aig',
      'united-india',
    ]);
  });

  it('uses saved sign-in details for the six password portals, Go Digit and Tata AIG (their OTP ID)', () => {
    expect(
      INSURER_PORTALS.filter(usesSavedLogin)
        .map((p) => p.id)
        .sort(),
    ).toEqual([
      'bajaj-allianz',
      'go-digit',
      'hdfc-ergo',
      'icici-lombard',
      'new-india',
      'niva-bupa',
      'tata-aig',
      'united-india',
    ]);
    // HDFC ERGO draws its page on a canvas: filled by keyboard after the advisor's click.
    expect(portal('hdfc-ergo')).toMatchObject({ loginMethod: 'password', automation: 'shortcut' });
    expect(portal('hdfc-ergo').form).toBeUndefined();
  });

  it('fills only the mobile number of an OTP sign-in (Go Digit), never a password or OTP', () => {
    expect(portal('go-digit')).toMatchObject({
      loginMethod: 'otp',
      automation: 'autofill',
      barrier: 'otp',
    });
    expect(portal('go-digit').form).toMatchObject({ username: '#phone' });
    expect(portal('go-digit').form?.password).toBeUndefined();
    expect(portal('go-digit').form?.captcha).toBeUndefined();
    expect(portal('go-digit').otpSignInId).toBe('mobile');
  });

  it('fills only the email address of Tata AIG (its Producer Username), never an OTP', () => {
    expect(portal('tata-aig')).toMatchObject({
      loginMethod: 'otp',
      automation: 'autofill',
      barrier: 'otp',
      otpSignInId: 'email',
    });
    expect(portal('tata-aig').form).toEqual({
      username: '#user-name',
      pages: [{ path: '/ipdsv2/login/', hashPrefix: '#/login' }],
    });
  });

  it("opens Royal Sundaram in the normal browser (its site refuses the app's), signed in by hand", () => {
    expect(portal('royal-sundaram')).toMatchObject({
      loginMethod: 'password',
      automation: 'manual',
      openInBrowser: true,
    });
    expect(portal('royal-sundaram').form).toBeUndefined();
    expect(INSURER_PORTALS.filter((p) => p.openInBrowser).map((p) => p.id)).toEqual([
      'royal-sundaram',
    ]);
  });

  it('refuses a portal opened in the normal browser that the app would fill', () => {
    const rs = portal('royal-sundaram');
    expect(
      insurerPortalSchema.safeParse({
        ...rs,
        automation: 'autofill',
        form: { username: '#uName', password: '#pWord', pages: [{ path: '/iPolicyMotor/login' }] },
      }).success,
    ).toBe(false);
    expect(insurerPortalSchema.safeParse(rs).success).toBe(true);
  });

  it('leaves Star Health to sign in by hand', () => {
    expect(portal('star-health')).toMatchObject({
      loginMethod: 'otp',
      automation: 'later',
      barrier: 'otp',
    });
    expect(portal('star-health').form).toBeUndefined();
  });

  it('takes an OTP ID only in its own form: 10 digits, or an email address', () => {
    expect(otpSignInIdValue('mobile', '90000 00001')).toBe('9000000001');
    expect(otpSignInIdValue('mobile', '+91 9000000001')).toBeNull();
    expect(otpSignInIdValue('mobile', 'agent@example.com')).toBeNull();
    expect(otpSignInIdValue('email', ' agent@example.com ')).toBe('agent@example.com');
    expect(otpSignInIdValue('email', 'agent.one@mail.example.co.in')).toBe(
      'agent.one@mail.example.co.in',
    );
    for (const no of [
      '9000000001',
      '+91 90000 00001',
      'agent@',
      '@example.com',
      'a b@example.com',
      'agent@example',
    ])
      expect(otpSignInIdValue('email', no)).toBeNull();
  });

  it('holds no sign-in details, only addresses and selectors', () => {
    const text = JSON.stringify(INSURER_PORTALS);
    // The user IDs Fiducial shared must never be written into the registry.
    for (const fragment of [
      'FIDU',
      'BR_FID',
      'FIDUCIAL.POS',
      'LC00000',
      'IM-80',
      'BR039',
      'BA5042',
      '@fiducial',
      '@brbajaj',
    ]) {
      expect(text.toUpperCase()).not.toContain(fragment.toUpperCase());
    }
    // Nor a mobile number (Go Digit's and Tata AIG's IDs were given as ones): never written here,
    // saved by the advisor. Written with spaces too ("+91 9xxxx xxxxx").
    expect(text).not.toMatch(/(?<!\d)[6-9]\d{9}(?!\d)/);
    expect(text).not.toMatch(/[6-9]\d{4} \d{5}/);
  });

  it('rejects inconsistent entries', () => {
    const good = portal('bajaj-allianz');
    const bad: unknown[] = [
      { ...good, startUrl: 'http://partner.bajajgeneral.com/' },
      { ...good, startUrl: 'https://user:pw@partner.bajajgeneral.com/' },
      { ...good, loginOrigin: 'https://evil.example' },
      { ...good, allowedOrigins: ['https://auth.prod.bajajgeneral.com'] },
      { ...good, automation: 'manual' }, // has a form but would not use it
      { ...portal('hdfc-ergo'), automation: 'autofill' }, // autofill without a form
      { ...portal('hdfc-ergo'), shortcutPages: undefined }, // shortcut without its pages
      { ...portal('star-health'), automation: 'shortcut', shortcutPages: [{ path: '/' }] }, // OTP
      { ...good, loginMethod: 'otp' }, // an OTP sign-in never fills a password
      { ...portal('go-digit'), form: { ...portal('go-digit').form, captcha: '#captcha' } },
      { ...good, form: { ...good.form, password: undefined } }, // a password sign-in without one
      { ...good, form: { ...good.form, username: 'input{color:red}' } },
      { ...good, extra: true },
      { ...portal('go-digit'), otpSignInId: undefined }, // an OTP sign-in filled: which ID?
      { ...good, otpSignInId: 'mobile' }, // a password sign-in has no OTP ID
      { ...portal('star-health'), otpSignInId: 'email' }, // not filled: nothing saved
      { ...portal('tata-aig'), otpSignInId: 'phone' },
      { ...portal('tata-aig'), form: { ...portal('tata-aig').form, usernameFirst: true } }, // no password
      { ...good, form: { ...good.form, usernameFirst: false } },
      { ...portal('hdfc-ergo'), allowedDomains: ['com'] }, // not a domain of its own
      { ...portal('hdfc-ergo'), allowedDomains: ['example.com'] }, // not the login's domain
    ];
    for (const entry of bad) expect(insurerPortalSchema.safeParse(entry).success).toBe(false);
    expect(insurerPortalSchema.safeParse(good).success).toBe(true);
  });
});

describe('mayFillLogin', () => {
  it.each([
    ['united-india', 'https://www.uiic.in/GCWebPortal/login/LoginAction.do?p=login'],
    ['united-india', 'https://www.uiic.in/GCWebPortal/login/LoginAction.do'],
    ['new-india', 'https://web.newindia.co.in/NIABancsPortal/IntermediaryLogin.html'],
    ['icici-lombard', 'https://nysa.icicilombard.com/#/login'],
    ['icici-lombard', 'https://nysa.icicilombard.com/#/login?returnUrl=%2Fhome'],
    ['hdfc-ergo', 'https://1up.hdfcergo.com/'],
    ['niva-bupa', 'https://uno.nivabupa.com/uno/#/login'],
    ['tata-aig', 'https://sellonline.tataaig.com/ipdsv2/login/#/login'],
    [
      'bajaj-allianz',
      'https://auth.prod.bajajgeneral.com/auth/realms/Bagic/protocol/openid-connect/auth?client_id=PartnerPortal&state=x',
    ],
    [
      'bajaj-allianz',
      'https://auth.prod.bajajgeneral.com/auth/realms/Bagic/login-actions/authenticate?session_code=x',
    ],
  ])('fills on the login page of %s', (id, url) => {
    expect(mayFillLogin(portal(id), url)).toBe(true);
  });

  it.each([
    // Another page of the same portal (after sign-in, for example a change-password page).
    ['united-india', 'https://www.uiic.in/GCWebPortal/home/HomeAction.do'],
    ['icici-lombard', 'https://nysa.icicilombard.com/#/dashboard'],
    ['icici-lombard', 'https://nysa.icicilombard.com/#/loginhistory'],
    ['niva-bupa', 'https://uno.nivabupa.com/uno/#/home'],
    ['bajaj-allianz', 'https://partner.bajajgeneral.com/'],
    // Look-alike and downgraded origins.
    ['united-india', 'http://www.uiic.in/GCWebPortal/login/LoginAction.do'],
    ['united-india', 'https://uiic.in/GCWebPortal/login/LoginAction.do'],
    ['united-india', 'https://www.uiic.in.evil.example/GCWebPortal/login/LoginAction.do'],
    ['united-india', 'https://www.uiic.in:8443/GCWebPortal/login/LoginAction.do'],
    ['united-india', 'https://x:y@www.uiic.in/GCWebPortal/login/LoginAction.do'],
    ['icici-lombard', 'https://evil.example/#/login'],
    // Other pages of the canvas portal, and portals without a fillable form.
    ['hdfc-ergo', 'https://1up.hdfcergo.com/home'],
    ['star-health', 'https://atompro.starhealth.in/sso/login'],
    // Tata AIG's and Royal Sundaram's other pages (the motor form Fiducial linked, signed in).
    ['tata-aig', 'https://sellonline.tataaig.com/ipdsv2/motor/privatecar/#/fwplan'],
    ['tata-aig', 'https://sellonline.tataaig.com/ipdsv2/login/#/allapplication'],
    ['royal-sundaram', 'https://ilounge.royalsundaram.in/iPolicyMotor/home'],
    ['royal-sundaram', 'https://ilounge.royalsundaram.net/iPolicyMotor/login'],
    ['united-india', 'not a url'],
  ])('refuses %s at %s', (id, url) => {
    expect(mayFillLogin(portal(id), url)).toBe(false);
  });
});

describe('mayNavigate', () => {
  it('keeps the main frame on the insurer’s own origins', () => {
    const bajaj = portal('bajaj-allianz');
    expect(mayNavigate(bajaj, 'https://partner.bajajgeneral.com/home', true)).toBe(true);
    expect(mayNavigate(bajaj, 'https://auth.prod.bajajgeneral.com/auth/x', true)).toBe(true);
    // The same partner site under Bajaj's former name: that address only.
    expect(mayNavigate(bajaj, 'https://partner.bajajallianz.com/home', true)).toBe(true);
    expect(mayNavigate(bajaj, 'https://www.bajajallianz.com/', true)).toBe(false);
    // Bajaj's own domain: its other addresses (single sign-on, products), not look-alikes.
    expect(mayNavigate(bajaj, 'https://webapi.bajajgeneral.com/sso/x', true)).toBe(true);
    expect(mayNavigate(bajaj, 'https://motor.bajajgeneral.com/quote', true)).toBe(true);
    expect(mayNavigate(bajaj, 'https://bajajgeneral.com.evil.example/', true)).toBe(false);
    expect(mayNavigate(bajaj, 'https://evilbajajgeneral.com/', true)).toBe(false);
    expect(mayNavigate(bajaj, 'http://webapi.bajajgeneral.com/', true)).toBe(false);
    expect(mayNavigate(bajaj, 'https://partner.bajajallianz.com.evil.example/', true)).toBe(false);
    expect(mayNavigate(bajaj, 'https://evil.example/', true)).toBe(false);
    expect(mayNavigate(bajaj, 'http://partner.bajajgeneral.com/', true)).toBe(false);
    expect(mayNavigate(bajaj, 'file:///etc/hosts', true)).toBe(false);
    expect(mayNavigate(bajaj, 'about:blank', true)).toBe(false);
  });

  it('lets HDFC ERGO reach its other hdfcergo.com addresses (its tiles), nothing else', () => {
    const hdfc = portal('hdfc-ergo');
    for (const url of [
      'https://ams.hdfcergo.com/redirection?token=x',
      'https://pie.hdfcergo.com/',
      'https://heapp21.hdfcergo.com/GenericPaymentUI/x.aspx',
      'https://hdfcergo.com/',
    ]) {
      expect(mayNavigate(hdfc, url, true)).toBe(true);
    }
    for (const url of [
      'http://ams.hdfcergo.com/',
      'https://ams.hdfcergo.com:8443/',
      'https://hdfcergo.com.evil.example/',
      'https://evilhdfcergo.com/',
      'https://user:pw@ams.hdfcergo.com/',
    ]) {
      expect(mayNavigate(hdfc, url, true)).toBe(false);
    }
    // Insurers without a domain of their own listed keep exact origins only.
    expect(mayNavigate(portal('niva-bupa'), 'https://www.nivabupa.com/', true)).toBe(false);
    // The sign-in form is still filled on 1up.hdfcergo.com only.
    expect(mayFillLogin(hdfc, 'https://ams.hdfcergo.com/')).toBe(false);
  });

  it('lets only sub-frames reach the CAPTCHA provider, and only for that insurer', () => {
    const recaptcha = 'https://www.google.com/recaptcha/api2/anchor?k=x';
    expect(mayNavigate(portal('new-india'), recaptcha, false)).toBe(true);
    expect(mayNavigate(portal('new-india'), recaptcha, true)).toBe(false);
    expect(mayNavigate(portal('united-india'), recaptcha, false)).toBe(false);
  });

  it('allows blank sub-frames, which pages create for their own use', () => {
    expect(mayNavigate(portal('new-india'), 'about:blank', false)).toBe(true);
    expect(mayNavigate(portal('new-india'), 'about:srcdoc', false)).toBe(true);
    expect(mayNavigate(portal('new-india'), 'javascript:alert(1)', false)).toBe(false);
    expect(mayNavigate(portal('new-india'), 'data:text/html,x', false)).toBe(false);
  });
});

describe('secureUpgrade', () => {
  it('loads an insurer’s own http address over https (United India’s login, after its session ends)', () => {
    const uiic = portal('united-india');
    expect(secureUpgrade(uiic, 'http://www.uiic.in/GCWebPortal/login/LoginAction.do?p=login')).toBe(
      'https://www.uiic.in/GCWebPortal/login/LoginAction.do?p=login',
    );
    expect(secureUpgrade(uiic, 'http://www.uiic.in/')).toBe('https://www.uiic.in/');
  });

  it('upgrades nothing outside the insurer’s own site, and never another port or a login in the address', () => {
    const uiic = portal('united-india');
    for (const url of [
      'http://210.212.234.62:8080/UserManualDownload/FreqAskedQuestions.jsp',
      'http://www.uiic.in:8080/x',
      'http://evil.example/www.uiic.in',
      'http://www.uiic.in.evil.example/',
      'http://user:pw@www.uiic.in/',
      'https://evil.example/',
      'https://www.uiic.in/already-secure',
      'ftp://www.uiic.in/',
      'not a url',
    ]) {
      expect(secureUpgrade(uiic, url)).toBeNull();
    }
  });

  it('follows each insurer’s own domains (HDFC ERGO’s hdfcergo.com addresses)', () => {
    const hdfc = portal('hdfc-ergo');
    expect(secureUpgrade(hdfc, 'http://pie.hdfcergo.com/Dashboard')).toBe(
      'https://pie.hdfcergo.com/Dashboard',
    );
    expect(secureUpgrade(hdfc, 'http://hdfcergo.com.evil.example/')).toBeNull();
  });
});

describe('Go Digit (Digit Plus)', () => {
  const digit = () => portal('go-digit');

  it('opens Digit Plus and its sign-in, nothing else', () => {
    expect(mayNavigate(digit(), 'https://plus.godigit.com/#/home', true)).toBe(true);
    expect(
      mayNavigate(
        digit(),
        'https://accounts.godigit.com/auth/realms/ABS-21/protocol/openid-connect/auth?client_id=DigitPlus',
        true,
      ),
    ).toBe(true);
    // Its other godigit.com addresses, as its pages hand them out; never look-alikes or http.
    expect(mayNavigate(digit(), 'https://www.godigit.com/', true)).toBe(true);
    expect(mayNavigate(digit(), 'https://godigit.com.evil.example/', true)).toBe(false);
    expect(mayNavigate(digit(), 'http://plus.godigit.com/', true)).toBe(false);
    // Cloudflare's "Verify your browser" check after sign-in: in its frame, never as the page.
    const check =
      'https://challenges.cloudflare.com/cdn-cgi/challenge-platform/h/b/turnstile/if/ov2/av0/rcv/x';
    expect(mayNavigate(digit(), check, false)).toBe(true);
    expect(mayNavigate(digit(), check, true)).toBe(false);
  });

  it('fills the mobile number on its sign-in pages only', () => {
    const accounts = 'https://accounts.godigit.com/auth/realms/ABS-21';
    expect(
      mayFillLogin(digit(), `${accounts}/protocol/openid-connect/auth?client_id=DigitPlus`),
    ).toBe(true);
    expect(mayFillLogin(digit(), `${accounts}/login-actions/authenticate?execution=x`)).toBe(true);
    expect(mayFillLogin(digit(), `${accounts}/account`)).toBe(false);
    expect(mayFillLogin(digit(), 'https://plus.godigit.com/#/home')).toBe(false);
    expect(
      mayFillLogin(digit(), `https://evil.example/auth/realms/ABS-21/login-actions/authenticate`),
    ).toBe(false);
  });

  it('is waiting for sign-in on accounts.godigit.com, signed in on Digit Plus', () => {
    // Any page there, not only the one with the mobile number box (the OTP, the Partner app code).
    expect(
      isSignInPage(
        digit(),
        'https://accounts.godigit.com/auth/realms/ABS-21/login-actions/required-action',
      ),
    ).toBe(true);
    expect(
      isSignInPage(
        digit(),
        'https://accounts.godigit.com/auth/realms/ABS-21/login-actions/authenticate',
      ),
    ).toBe(true);
    expect(isSignInPage(digit(), 'https://plus.godigit.com/#/home')).toBe(false);
  });

  it('keeps the sign-in page rule of the other portals as it was', () => {
    // A portal the app fills: its form's page only.
    expect(
      isSignInPage(portal('united-india'), 'https://www.uiic.in/GCWebPortal/login/LoginAction.do'),
    ).toBe(true);
    expect(
      isSignInPage(portal('united-india'), 'https://www.uiic.in/GCWebPortal/login/HomeAction.do'),
    ).toBe(false);
    // Signed in by hand on the same site as the portal: never told apart (as before).
    expect(isSignInPage(portal('star-health'), 'https://atompro.starhealth.in/sso/login')).toBe(
      false,
    );
  });
});

describe('Royal Sundaram and Tata AIG (8 December 2026)', () => {
  it('keeps each on its own site; reCAPTCHA in a frame on Tata AIG only', () => {
    const rs = portal('royal-sundaram');
    const tata = portal('tata-aig');
    expect(mayNavigate(rs, 'https://ilounge.royalsundaram.in/iPolicyMotor/login', true)).toBe(true);
    expect(mayNavigate(rs, 'https://kyc.royalsundaram.in/', true)).toBe(true);
    expect(mayNavigate(rs, 'https://royalsundaram.in.evil.example/', true)).toBe(false);
    expect(mayNavigate(rs, 'https://api.razorpay.com/v1/checkout/public', false)).toBe(false);
    expect(mayNavigate(tata, 'https://sellonline.tataaig.com/ipdsv2/motor/privatecar/', true)).toBe(
      true,
    );
    expect(mayNavigate(tata, 'https://www.google.com/recaptcha/api2/anchor', false)).toBe(true);
    expect(mayNavigate(tata, 'https://www.google.com/', true)).toBe(false);
    expect(mayNavigate(rs, 'https://www.google.com/recaptcha/api2/anchor', false)).toBe(false);
  });

  it('is waiting for sign-in on their sign-in pages only', () => {
    // Royal Sundaram opens in the normal browser: the app never watches its pages.
    expect(
      mayFillLogin(portal('royal-sundaram'), 'https://ilounge.royalsundaram.in/iPolicyMotor/login'),
    ).toBe(false);
    // Tata AIG asks for the OTP on its sign-in page itself.
    expect(
      isSignInPage(portal('tata-aig'), 'https://sellonline.tataaig.com/ipdsv2/login/#/login'),
    ).toBe(true);
    expect(
      isSignInPage(
        portal('tata-aig'),
        'https://sellonline.tataaig.com/ipdsv2/login/#/allapplication',
      ),
    ).toBe(false);
  });
});
