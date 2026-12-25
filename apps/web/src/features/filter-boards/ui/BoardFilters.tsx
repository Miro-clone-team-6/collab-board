"use client";

import type { BoardListOrder, BoardListScope, BoardListSort } from "@packages/contracts";
import {
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@packages/ui/components";
import { Search } from "lucide-react";
import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  type BoardListFilters,
  dateInputToEnd,
  dateInputToStart,
  isoToDateInput,
  parseBoardListFilters,
} from "../model/board-list-filters";

const SCOPE_ITEMS = {
  all: "Все доски",
  owned: "Мои",
  shared: "Расшаренные",
} as const;

const ROLE_ITEMS = {
  all: "Любая роль",
  owner: "Владелец",
  editor: "Редактор",
  viewer: "Наблюдатель",
} as const;

const SORT_ITEMS = {
  "updatedAt:desc": "Сначала новые",
  "updatedAt:asc": "Сначала старые",
  "title:asc": "По названию А–Я",
  "title:desc": "По названию Я–А",
  "createdAt:desc": "Сначала созданные",
} as const;

function isScope(value: string): value is BoardListScope {
  return value in SCOPE_ITEMS;
}

function isRoleFilter(value: string): value is keyof typeof ROLE_ITEMS {
  return value in ROLE_ITEMS;
}

function isSortValue(value: string): value is keyof typeof SORT_ITEMS {
  return value in SORT_ITEMS;
}

function isSortField(value: string | undefined): value is BoardListSort {
  return value === "updatedAt" || value === "createdAt" || value === "title";
}

function isOrder(value: string | undefined): value is BoardListOrder {
  return value === "asc" || value === "desc";
}

function writeFilters(
  pathname: string,
  current: URLSearchParams,
  patch: Partial<Record<keyof BoardListFilters, string | undefined>>,
): Route {
  const next = new URLSearchParams(current);
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || value === "" || value === "all") next.delete(key);
    else next.set(key, value);
  }
  const query = next.toString();
  return (query === "" ? pathname : `${pathname}?${query}`) as Route;
}

export function BoardFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filters = parseBoardListFilters(searchParams);
  const sortValue = `${filters.sort}:${filters.order}`;

  function replace(patch: Partial<Record<keyof BoardListFilters, string | undefined>>) {
    router.replace(writeFilters(pathname, searchParams, patch));
  }

  return (
    <div className="flex flex-col gap-3">
      <Input
        aria-label="Поиск досок"
        placeholder="Поиск по названию"
        startIcon={<Search />}
        value={filters.q ?? ""}
        onChange={(event) => replace({ q: event.target.value })}
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select
          value={filters.scope}
          items={SCOPE_ITEMS}
          onValueChange={(value) => {
            if (value === null || !isScope(value)) return;
            replace({ scope: value });
          }}
        >
          <SelectTrigger aria-label="Какие доски показывать">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(SCOPE_ITEMS).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={filters.role ?? "all"}
          items={ROLE_ITEMS}
          onValueChange={(value) => {
            if (value === null || !isRoleFilter(value)) return;
            replace({ role: value === "all" ? undefined : value });
          }}
        >
          <SelectTrigger aria-label="Роль на доске">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(ROLE_ITEMS).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={sortValue in SORT_ITEMS ? sortValue : "updatedAt:desc"}
          items={SORT_ITEMS}
          onValueChange={(value) => {
            if (value === null || !isSortValue(value)) return;
            const [sort, order] = value.split(":");
            if (!isSortField(sort) || !isOrder(order)) return;
            replace({ sort, order });
          }}
        >
          <SelectTrigger aria-label="Сортировка">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(SORT_ITEMS).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="grid grid-cols-2 gap-2">
          <Input
            type="date"
            aria-label="Изменена с"
            value={isoToDateInput(filters.updatedFrom)}
            onChange={(event) => replace({ updatedFrom: dateInputToStart(event.target.value) })}
          />
          <Input
            type="date"
            aria-label="Изменена по"
            value={isoToDateInput(filters.updatedTo)}
            onChange={(event) => replace({ updatedTo: dateInputToEnd(event.target.value) })}
          />
        </div>
      </div>
    </div>
  );
}
