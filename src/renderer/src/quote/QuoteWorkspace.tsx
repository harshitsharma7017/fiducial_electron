// The quote workspace: a drawer for one client (or vehicle), where the advisor chooses the
// insurer and product, then fills the run's details and starts it. The product panels are the
// screens' own (their fields, checks and automation calls are unchanged); this only hosts them.
// While a run fills the insurer's form, and whenever an insurer's tab is shown, the drawer steps
// aside (kept, with its fields and result); after a run it offers the insurer's tab, where the
// advisor finishes what the run left (./run.ts).
import { ExternalLink, FileDown, MousePointerClick } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { InsurerAvatar } from '../insurers/branding';
import { isInsurerNamePaused, isProductRemoved } from '../../../shared/insurers/availability';
import { usePortalTabs } from '../insurers/PortalTabs';
import { Modal } from '../ui/Modal';
import { onQuoteRun, openQuotePdf, showInsurerTab } from './run';
import { QuoteFinishCard } from './QuoteFinish';

export interface QuoteOption {
  key: string;
  insurer: string;
  label: string;
  description: string;
  /** Why it cannot be used for this client (shown, and the option is disabled). */
  unavailable?: string;
}

export function QuoteWorkspace(props: {
  open: boolean;
  /** The client or vehicle the quote is for. */
  subject: string;
  options: QuoteOption[];
  selected: string | null;
  onSelect: (key: string) => void;
  onClose: () => void;
  /** The chosen product's panel. */
  children: ReactNode;
}): React.JSX.Element {
  const { selected } = props;
  // A paused insurer's products, and removed products, are not offered (availability.ts).
  const options = props.options.filter(
    (o) => !isInsurerNamePaused(o.insurer) && !isProductRemoved(o.key),
  );
  const [running, setRunning] = useState(false);
  const [ranFor, setRanFor] = useState<{
    insurerId: string;
    tabId: string | null;
    pdf: string | null;
  } | null>(null);
  const [pdfProblem, setPdfProblem] = useState(false);
  const tabs = usePortalTabs(props.open);
  useEffect(() => {
    if (!props.open) return;
    return onQuoteRun((event) => {
      setRunning(event.phase === 'start');
      if (event.phase === 'end') {
        setRanFor({ insurerId: event.insurerId, tabId: event.tabId, pdf: event.pdf });
        setPdfProblem(false);
      }
    });
  }, [props.open]);
  useEffect(() => {
    setRanFor(null);
  }, [selected, props.open]);
  const hidden = running || (tabs?.active ?? null) !== null;
  const single = options.length === 1;
  const chosen = options.find((o) => o.key === selected) ?? null;
  const insurers = [...new Set(options.map((o) => o.insurer))];
  const steps = single
    ? ['Fill the details', 'Run in the insurer portal']
    : ['Choose product', 'Fill the details', 'Run in the insurer portal'];
  const current = ranFor ? steps.length - 1 : single || chosen ? steps.length - 2 : 0;

  return (
    <Modal
      open={props.open}
      variant="drawer"
      size={single ? 'default' : 'wide'}
      title={chosen ? `${chosen.insurer} · ${chosen.label}` : 'New quote'}
      subtitle={`For ${props.subject}`}
      onClose={props.onClose}
      hidden={hidden}
    >
      <ol className="qw-steps" aria-label="Steps">
        {steps.map((s, i) => (
          <li key={s} data-state={i < current ? 'done' : i === current ? 'current' : 'next'}>
            <span className="qw-step-num">{i + 1}</span>
            {s}
          </li>
        ))}
      </ol>
      {ranFor && (
        <div className="qw-continue">
          <span>Check the insurer&rsquo;s form, and finish anything listed below there.</span>
          <button type="button" onClick={() => void showInsurerTab(ranFor.insurerId, ranFor.tabId)}>
            <ExternalLink size={16} aria-hidden="true" />
            Go to {chosen?.insurer ?? 'the insurer'}&rsquo;s tab
          </button>
        </div>
      )}
      {/* Only in the drawer the run started from: the form it left is this client's. */}
      {ranFor && <QuoteFinishCard insurer={chosen?.insurer ?? 'the insurer'} />}
      {ranFor?.pdf && (
        <div className="qw-continue" role="status">
          <span>
            Quote saved as a PDF in Downloads: <strong>{ranFor.pdf}</strong>
            {pdfProblem && ' (it could not be opened: find it in your Downloads folder)'}
          </span>
          <button
            type="button"
            onClick={() =>
              void openQuotePdf(ranFor.pdf ?? '').then((opened) => setPdfProblem(!opened))
            }
          >
            <FileDown size={16} aria-hidden="true" />
            Open PDF
          </button>
        </div>
      )}
      {!single && (
        <div className="qw-groups">
          {insurers.map((insurer) => (
            <section key={insurer} aria-label={insurer}>
              <div className="qw-group-head">
                <InsurerAvatar name={insurer} />
                {insurer}
              </div>
              <div className="qw-options">
                {options
                  .filter((o) => o.insurer === insurer)
                  .map((o) => (
                    <button
                      key={o.key}
                      type="button"
                      className="qw-option"
                      aria-pressed={o.key === selected}
                      disabled={!!o.unavailable}
                      title={o.unavailable}
                      onClick={() => props.onSelect(o.key)}
                    >
                      <strong>{o.label}</strong>
                      <span>{o.unavailable ?? o.description}</span>
                    </button>
                  ))}
              </div>
            </section>
          ))}
        </div>
      )}
      {chosen ? (
        <div className={single ? undefined : 'qw-panel'}>
          {!single && <p className="qw-section-title">Details</p>}
          {props.children}
        </div>
      ) : (
        <p className="qw-empty">
          <MousePointerClick size={18} aria-hidden="true" />
          Choose an insurer&rsquo;s product above. The app fills the insurer&rsquo;s own form in its
          tab; nothing is submitted for you.
        </p>
      )}
    </Modal>
  );
}
