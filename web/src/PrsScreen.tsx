import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { UnauthorizedError } from "./api";
import { exerciseNamer } from "./exerciseNames";
import { fetchExercises } from "./exercises";
import { fetchPrs, prSet, prValue, repWeight, repWeightReps } from "./prs";
import type { ExercisePrs, Pr } from "./prs";

/** The PRs screen: the standard exercises by period. */
export function PrsScreen({ onUnauthorized }: { onUnauthorized: () => void }) {
  // null: not loaded yet.
  const [prs, setPrs] = useState<ExercisePrs[] | null>(null);
  const [nameOf, setNameOf] = useState<(id: string) => string>(() => () => "");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchPrs(), fetchExercises()]).then(
      ([list, exercises]) => {
        setNameOf(() => exerciseNamer(exercises));
        setPrs(list);
      },
      (e: unknown) => {
        if (e instanceof UnauthorizedError) onUnauthorized();
        else setError("Could not load PRs.");
      },
    );
  }, [onUnauthorized]);

  return (
    <section>
      <h1 className="mt-6 mb-4 text-2xl font-bold">PRs</h1>
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      {prs && (
        <>
          <Card className="py-0">
            <Table className="text-base">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-3.5 text-muted-foreground">Exercise</TableHead>
                  <TableHead className="px-2 text-muted-foreground">90 days</TableHead>
                  <TableHead className="px-3.5 text-muted-foreground">All time</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {prs.map((row) => (
                  <ExerciseRows key={row.exercise_id} row={row} name={nameOf(row.exercise_id)} />
                ))}
              </TableBody>
            </Table>
          </Card>
          <p className="mt-3 text-sm text-muted-foreground">
            Pull-ups: the most reps in a set without a weight. The others: the estimated 1RM of a
            set of up to 12 reps. Tap an exercise to see the weights that 1RM stands for at 2 to 5
            reps.
          </p>
        </>
      )}
    </section>
  );
}

/**
 * The row of an exercise. A Big Three row with a PR opens on a tap to show, under each
 * period, the weights its estimated 1RM stands for at 2 to 5 reps.
 */
function ExerciseRows({ row, name }: { row: ExercisePrs; name: string }) {
  const [open, setOpen] = useState(false);
  const reps = repWeightReps(row);
  const expandable = reps.length > 0;
  const shown = open ? reps : [];

  return (
    <>
      <TableRow
        className={`hover:bg-transparent ${expandable ? "cursor-pointer" : ""} ${open ? "border-0" : ""}`}
        onClick={expandable ? () => setOpen(!open) : undefined}
      >
        <TableCell className="px-3.5 py-3 align-top whitespace-normal">
          {expandable ? (
            // The click reaches the row, which toggles.
            <button type="button" className="flex items-start gap-1 text-left" aria-expanded={open}>
              {name}
              <ChevronDown
                className={`mt-1 size-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
                aria-hidden
              />
            </button>
          ) : (
            name
          )}
        </TableCell>
        <PrCell className="px-2" pr={row.days_90} />
        <PrCell className="px-3.5" pr={row.all_time} />
      </TableRow>
      {shown.map((r, i) => {
        const last = i === shown.length - 1;
        const padding = last ? "pt-1 pb-3" : "py-1";
        return (
          <TableRow
            key={r}
            className={`text-sm text-muted-foreground tabular-nums hover:bg-transparent ${last ? "" : "border-0"}`}
          >
            <TableCell className={`px-3.5 text-right ${padding}`}>{r} reps</TableCell>
            <TableCell className={`px-2 ${padding}`}>{repWeight(row.days_90, r) ?? "—"}</TableCell>
            <TableCell className={`px-3.5 ${padding}`}>
              {repWeight(row.all_time, r) ?? "—"}
            </TableCell>
          </TableRow>
        );
      })}
    </>
  );
}

/** A PR with the set and the date it comes from, or a dash if there is none. */
function PrCell({ pr, className }: { pr: Pr | null; className: string }) {
  return (
    <TableCell className={`${className} py-3 align-top whitespace-normal tabular-nums`}>
      {pr ? (
        <>
          <div className="font-semibold">{prValue(pr)}</div>
          <div className="text-sm text-muted-foreground">{prSet(pr)}</div>
          <div className="text-sm whitespace-nowrap text-muted-foreground">{pr.date}</div>
        </>
      ) : (
        <span className="text-muted-foreground" aria-label="No PR">
          —
        </span>
      )}
    </TableCell>
  );
}
