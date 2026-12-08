import "@specdev/specscript";

using SpecScript;

namespace Lab2;

/**
 * Сверка симулятора и Go на вызовах и параметрах (0.12):
 * - параметр, который читает эффект (Pool.Load: input.wagons), — данные команды, а не новое значение поля wagons;
 * - фабрика с двумя вызовами (Deal.CreateDeal → a.Take, b.Take): args второго — по состоянию до команды, хотя первый
 *   вызов уже изменил «a»;
 * - (0.12.2) фабрика с несколькими вызовами, args которых читают input (Go копировал input как агрегат), и обязательное
 *   значение (self.id) в необязательный параметр вызванной команды (Go — без указателя): Pool.Mark.
 */
enum PoolStatus { Open }

@aggregate
@initial(PoolStatus.Open)
@terminal()
@sample(#{ id: "pool_1", name: "склад", free: 10, wagons: 0, kind: CaseKind.Request })
model Pool {
  id: string;
  @status status: PoolStatus;
  name: string;
  free: int32;
  wagons: int32;
  note?: string;
  lastDealId?: string;
  /** (0.13.2) поле-перечисление со строкой справочника: сделка читает его через связь — a.kindRow.level */
  @ref(CaseKind, "kindRow") kind: CaseKind;
}

@error model NotEnough {}
@error model NothingFree {}

@commands(Pool)
interface PoolCommands {
  /** Привезли вагоны — свободного больше; поле wagons параметр не трогает. */
  @by(Actor.Clerk)
  @from(PoolStatus.Open)
  @keepStatus
  @effect("free", "self.free + input.wagons")
  Load(wagons: int32): void;

  @by(Actor.System)
  @internalCommand
  @from(PoolStatus.Open)
  @keepStatus
  @guard("input.n > 0", NothingFree)
  @guard("input.n <= self.free", NotEnough)
  @effect("free", "self.free - input.n")
  Take(n: int32): void;

  @by(Actor.System)
  @internalCommand
  @from(PoolStatus.Open)
  @keepStatus
  @effect("note", "input.note")
  @effect("lastDealId", "input.dealId")
  Mark(note?: string, dealId?: string): void;
}

enum DealStatus { Open }

@aggregate
@initial(DealStatus.Open)
@terminal()
@sample(#{ id: "deal_1", aId: "pool_1", bId: "pool_2", qty: 0, level: 0 })
model Deal {
  id: string;
  @status status: DealStatus;
  @ref(Pool, "a") aId: string;
  @ref(Pool, "b") bId: string;
  qty: int32;
  level: int32;
}

@commands(Deal)
interface DealCommands {
  /** Сделка берёт из обоих складов меньшее из свободного — по состоянию до сделки. */
  @by(Actor.Clerk)
  @factory
  @branch(#{ set: #{ aId: "input.aId", bId: "input.bId", qty: "a.free < b.free ? a.free : b.free", level: "a.kindRow.level" }, emits: #[],
    invokes: #[#{ command: "a.Take", args: #{ n: "a.free < b.free ? a.free : b.free" } },
               #{ command: "b.Take", args: #{ n: "a.free < b.free ? a.free : b.free" } },
               #{ command: "a.Mark", args: #{ note: "input.tag", dealId: "self.id" } }] })
  CreateDeal(@ref(Pool, "a") aId: string, @ref(Pool, "b") bId: string, tag: string): void;

  /** Обычная команда: id сделки — в необязательный параметр вызванной. */
  @by(Actor.Clerk)
  @from(DealStatus.Open)
  @branch(#{ to: DealStatus.Open, invokes: #[#{ command: "b.Mark", args: #{ dealId: "self.id" } }] })
  Touch(): void;
}
