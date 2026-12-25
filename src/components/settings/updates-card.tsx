"use client";

import { RefreshCw } from "lucide-react";
import { useUpdates } from "@/components/settings/use-updates";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";

export function UpdatesCard() {
  const { state, version, news, turnOn, turnOff, check } = useUpdates();
  if (!state) return null;
  return (
    <Card className="mt-4 space-y-4">
      <CardHeader title="Updates" icon={RefreshCw} />
      <p className="text-sm text-text-secondary">
        {state === "on"
          ? "Atlas keeps itself up to date. It looks about once a day, while your phone is idle and on Wi-Fi."
          : "Atlas can update itself while your phone is idle and on Wi-Fi. It gets new versions from its page on GitHub, sends nothing you wrote, and your entries stay."}
      </p>
      {state === "off" ? <p className="text-sm text-text-secondary">Android will ask you to allow Atlas to install apps. It only ever installs itself.</p> : null}
      {state === "blocked" ? <p role="alert" className="text-sm text-critical">Android isn&apos;t letting Atlas install yet. Tap Allow, then switch on &quot;Allow from this source&quot;.</p> : null}
      <div className="flex gap-2">
        {state === "on"
          ? <><Button type="button" variant="primary" size="lg" className="flex-1" onClick={check}>Check now</Button><Button type="button" size="lg" onClick={turnOff}>Turn off</Button></>
          : <Button type="button" variant="primary" size="lg" className="flex-1" onClick={turnOn}>{state === "blocked" ? "Allow" : "Update by itself"}</Button>}
      </div>
      <p role="status" className="text-xs text-text-muted">{news ?? `You have Atlas ${version}. An update is about 140 MB.`}</p>
    </Card>
  );
}
