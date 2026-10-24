"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { type ChallengeCard as Card, matchesCardSearch, NEW_CHALLENGE_PATH } from "../../../lib/challenges/catalog.ts";
import { PlusIcon } from "../board/board-icons.tsx";
import { PageTop } from "../page-top.tsx";
import { Button, ButtonLink } from "../ui/button.tsx";
import { EmptyState } from "../ui/empty-state.tsx";
import { SearchIcon } from "../ui/icons.tsx";
import { SearchInput } from "../ui/search-input.tsx";
import { Toolbar } from "../ui/toolbar.tsx";
import { ChallengeCard } from "./challenge-card.tsx";
import { CHALLENGE_TEXT } from "./texts.ts";

const TEXT = CHALLENGE_TEXT.list;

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
            <Button variant="ghost" size="sm" icon={<SearchIcon />} aria-label={TEXT.searchToggle} aria-pressed={isSearching} onClick={() => setSearching(!isSearching)} />
            <ButtonLink href={NEW_CHALLENGE_PATH} variant="primary" size="sm" icon={<PlusIcon />} aria-label={TEXT.add} />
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
          <EmptyState title={TEXT.empty} text={TEXT.emptyText} />
        ) : (
          <div className="challenge-grid">
            {shown.map((card) => (
              <ChallengeCard key={card.id} card={card} onChanged={() => router.refresh()} onError={setError} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
