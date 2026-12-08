// Сервис ветклиники: HTTP API модели, доставка событий в Kafka, таймеры записей и прививок.
//
// Настройки — переменные окружения:
//
//	VET_DATABASE_URL   строка подключения к Postgres (обязательна); схема уже создана миграциями (init-контейнер, migrations/)
//	VET_HTTP_ADDR      адрес HTTP, по умолчанию :8080
//	VET_KAFKA_BROKERS  брокеры Kafka через запятую; не заданы — события копятся в outbox до подключения
//	VET_TZ             пояс таймеров прививок, по умолчанию Europe/Moscow
//
// Кто выполняет запрос — заголовки X-Actor (роль) и X-Actor-Id: их ставит шлюз после входа. Сервис заголовкам доверяет,
// поэтому снаружи он доступен только через шлюз.
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/twmb/franz-go/pkg/kgo"
	"golang.org/x/sync/errgroup"

	"specdev/specscript/specrt"
	"specdev/vetclinic/api"
	"specdev/vetclinic/domain"
	"specdev/vetclinic/impl"
	"specdev/vetclinic/kafka"
	"specdev/vetclinic/pg"
)

func main() {
	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(log)
	if err := run(log); err != nil && !errors.Is(err, context.Canceled) {
		log.Error("сервис остановлен с ошибкой", "err", err)
		os.Exit(1)
	}
}

func run(log *slog.Logger) error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	url := os.Getenv("VET_DATABASE_URL")
	if url == "" {
		return errors.New("VET_DATABASE_URL не задан")
	}
	loc, err := time.LoadLocation(env("VET_TZ", "Europe/Moscow"))
	if err != nil {
		return fmt.Errorf("VET_TZ: %w", err)
	}
	db, err := pgxpool.New(ctx, url)
	if err != nil {
		return fmt.Errorf("база: %w", err)
	}
	defer db.Close()
	if err := db.Ping(ctx); err != nil {
		return fmt.Errorf("база: %w", err)
	}

	svc := domain.NewService(pg.New(db), pg.NewIDs(db), impl.Effects())
	mux := http.NewServeMux()
	api.Routes(mux, svc, api.WithActor(api.HeaderActor))
	srv := &http.Server{Addr: env("VET_HTTP_ADDR", ":8080"), Handler: mux, ReadHeaderTimeout: 10 * time.Second}

	timers := &impl.Timers{Svc: svc, Log: log}
	appointments := &specrt.Loop{Drain: timers.Appointments, Every: time.Minute}
	// напоминания о прививках — днём, а не ночью
	vaccinations := &specrt.Daily{Run: timers.Vaccinations, Loc: loc, At: 10 * time.Hour, Log: log}

	g, ctx := errgroup.WithContext(ctx)
	g.Go(func() error { return appointments.Run(ctx) })
	g.Go(func() error { return vaccinations.Start(ctx) })
	if brokers := os.Getenv("VET_KAFKA_BROKERS"); brokers != "" {
		cl, err := kgo.NewClient(kgo.SeedBrokers(strings.Split(brokers, ",")...))
		if err != nil {
			return fmt.Errorf("kafka: %w", err)
		}
		defer cl.Close()
		relay := &pg.Relay{DB: db, Pub: kafka.New(cl), Source: "vetclinic"}
		g.Go(func() error { return relay.Run(ctx, time.Second) })
	} else {
		log.Warn("VET_KAFKA_BROKERS не задан: события копятся в outbox и уйдут после подключения Kafka")
	}
	g.Go(func() error {
		log.Info("HTTP", "addr", srv.Addr)
		if err := srv.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
			return err
		}
		return nil
	})
	g.Go(func() error {
		<-ctx.Done()
		sctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		return srv.Shutdown(sctx)
	})
	return g.Wait()
}

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}
