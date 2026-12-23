import { Route, Router as BaseRouter, Switch } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import DinnerPlanner from "@/pages/dinner-planner";
import NotFound from "@/pages/not-found";

// The demo answers at its own address and under the site's path, so the base depends on the address.
const sitePath = import.meta.env.BASE_URL.replace(/\/$/, "");
const { pathname } = window.location;
const routerBase = pathname === sitePath || pathname.startsWith(`${sitePath}/`) ? sitePath : "";

function Router() {
  return (
    <BaseRouter base={routerBase}>
      <Switch>
        <Route path="/" component={DinnerPlanner} />
        <Route component={NotFound} />
      </Switch>
    </BaseRouter>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
