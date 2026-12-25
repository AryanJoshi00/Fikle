"use client";
import { useEffect, useState } from "react";
import { Button, ButtonLink, Empty } from "./parts";
import { report } from "./trouble";

/** X3, and X2 when the cause is the connection. */
export function Problem({ error, retry }: { error: unknown; retry: () => void }) {
  const [offline, setOffline] = useState(false);
  useEffect(() => setOffline(!navigator.onLine), []);
  useEffect(() => report(error), [error]);
  return (
    <div className="px-4"><Empty title={offline ? "No connection" : "Something went wrong"} action={<><Button onClick={() => retry()}>Try again</Button>{!offline && <ButtonLink href="/" look="second">Go to Home</ButtonLink>}</>}>
      {offline ? "Check your connection, then try again." : "We couldn’t load this page. Nothing you saved is lost."}
    </Empty></div>
  );
}
