'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>The Ledger API could not be reached</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <p className="text-muted-foreground">{error.message}</p>
        <p className="text-muted-foreground">
          Check <code>LEDGER_API_URL</code> and <code>LEDGER_API_KEY</code>.
        </p>
        <Button variant="outline" onClick={reset}>
          Try again
        </Button>
      </CardContent>
    </Card>
  );
}
