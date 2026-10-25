/** Who to write to (Settings > Organisation, Candidate contact), linked: under the expired and invalid link notices, as the walkthrough intro does. */
export function SupportLine({ contact }: { readonly contact: string }) {
  return (
    <p className="muted">
      Questions? Write to <a href={`mailto:${contact}`}>{contact}</a>.
    </p>
  );
}
