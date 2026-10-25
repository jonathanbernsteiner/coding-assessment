"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { type ChallengeCard as Card, matchesCardSearch, NEW_CHALLENGE_PATH } from "../../../lib/challenges/catalog.ts";
import { PlusIcon } from "../board/board-icons.tsx";
import { ToastHost } from "../candidate-actions/toast-host.tsx";
import { PageTop } from "../page-top.tsx";
import { Button, ButtonLink } from "../ui/button.tsx";
import { EmptyState } from "../ui/empty-state.tsx";
import { SearchIcon } from "../ui/icons.tsx";
import { SearchInput } from "../ui/search-input.tsx";
import { Toolbar } from "../ui/toolbar.tsx";
import { ChallengeCard } from "./challenge-card.tsx";
import { CHALLENGE_TEXT } from "./texts.ts";

const TEXT = CHALLENGE_TEXT.list;

interface EmptyProps {
  readonly total: number;
  readonly archivedCount: number;
  readonly showsArchived: boolean;
  readonly query: string;
  readonly onShowArchived: () => void;
}

/** Why nothing is shown: no challenge yet, every one archived (with the way to see them), or the search matched nothing. */
function EmptyChallenges({ total, archivedCount, showsArchived, query, onShowArchived }: EmptyProps) {
  if (total === 0) return <EmptyState title={TEXT.none} text={TEXT.noneText} />;
  if (!showsArchived && query.trim() === "" && archivedCount === total) {
    return (
      <EmptyState title={TEXT.allArchived} text={TEXT.allArchivedText} action={<Button variant="secondary" size="sm" onClick={onShowArchived}>{TEXT.showArchived}</Button>} />
    );
  }
  return <EmptyState title={TEXT.empty} text={TEXT.emptyText} />;
}

/** The Challenges list (ref 24): crumb, search and "+" in the topbar, the cards; archived ones under "Show archived". */
export function ChallengesView({ cards }: { readonly cards: readonly Card[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [isSearching, setSearching] = useState(false);
  const [showsArchived, setShowsArchived] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const archivedCount = cards.filter((card) => card.isArchived).length;
  const shown = cards.filter((card) => (showsArchived || !card.isArchived) && matchesCardSearch(card, query));
  const hasToolbar = isSearching || archivedCount > 0;

  return (
    <div className="dx-page">
      <PageTop
        current={CHALLENGE_TEXT.title}
        actions={
          <>
            <Button variant="ghost" size="sm" icon={<SearchIcon />} aria-label={TEXT.searchToggle} title={TEXT.searchToggle} aria-pressed={isSearching} onClick={() => setSearching(!isSearching)} />
            <ButtonLink href={NEW_CHALLENGE_PATH} variant="primary" size="sm" icon={<PlusIcon />}>
              {TEXT.add}
            </ButtonLink>
          </>
        }
      />
      {hasToolbar ? (
        <Toolbar
          end={archivedCount > 0 ? <Button variant="ghost" size="sm" aria-pressed={showsArchived} onClick={() => setShowsArchived(!showsArchived)}>{showsArchived ? TEXT.hideArchived : TEXT.showArchived}</Button> : undefined}
        >
          {isSearching ? <SearchInput label={TEXT.search} placeholder={TEXT.search} autoFocus value={query} onSearch={setQuery} /> : <span />}
        </Toolbar>
      ) : null}
      <div className="dx-body challenges-page">
        {error === null ? null : <p className="error" role="alert">{error}</p>}
        {shown.length === 0 ? (
          <EmptyChallenges total={cards.length} archivedCount={archivedCount} showsArchived={showsArchived} query={query} onShowArchived={() => setShowsArchived(true)} />
        ) : (
          <div className="challenge-grid">
            {shown.map((card) => (
              <ChallengeCard key={card.id} card={card} onChanged={() => router.refresh()} onError={setError} />
            ))}
          </div>
        )}
      </div>
      <ToastHost />
    </div>
  );
}
