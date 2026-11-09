import { useEffect, useState } from "react";
import {
  initBuyersTable,
  getRecentBuyers,
  searchBuyers,
  upsertBuyerFromInvoiceInput,
} from "../../../modules/buyers/buyerRepository";
import { InvoiceDraftInput } from "../../../models/invoiceDraft";
import { SavedBuyer } from "../../../modules/buyers/buyer.types";

export function useBuyerMemory() {
  const [recentBuyers, setRecentBuyers] = useState<SavedBuyer[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    initBuyersTable().then(() => {
      loadRecentBuyers();
    });
  }, []);

  async function loadRecentBuyers(limit = 10) {
    setLoading(true);
    try {
      const items = await getRecentBuyers(limit);
      setRecentBuyers(items);
    } catch (err) {
      console.warn("loadRecentBuyers error", err);
    } finally {
      setLoading(false);
    }
  }

  async function searchBuyerList(query: string, limit = 20) {
    setSearchQuery(query);
    if (!query) {
      await loadRecentBuyers();
      return;
    }
    setLoading(true);
    try {
      const items = await searchBuyers(query, limit);
      setRecentBuyers(items);
    } catch (err) {
      console.warn("searchBuyerList error", err);
    } finally {
      setLoading(false);
    }
  }

  async function refreshBuyers() {
    await loadRecentBuyers();
  }

  async function saveBuyerFromInput(input: InvoiceDraftInput) {
    try {
      await upsertBuyerFromInvoiceInput(input);
      await loadRecentBuyers();
    } catch (err) {
      console.warn("saveBuyerFromInput error", err);
    }
  }

  function selectBuyer(buyer: SavedBuyer, onSelect?: (b: SavedBuyer) => void) {
    if (onSelect) onSelect(buyer);
  }

  return {
    recentBuyers,
    searchQuery,
    setSearchQuery,
    loading,
    loadRecentBuyers,
    searchBuyerList,
    selectBuyer,
    refreshBuyers,
    saveBuyerFromInput,
  };
}
