import { parseFoldedStacks, type FlameNode } from '$lib/core/presets/flame.js';

export const rubyFlameTree: FlameNode = {
  id: 'root',
  name: 'root',
  value: 142.8,
  selfValue: 0,
  children: [
    {
      id: 'rack',
      name: 'ActionDispatch::Executor#call',
      module: 'ActionDispatch',
      file: 'actionpack/executor.rb',
      line: 14,
      value: 118.4,
      selfValue: 4.2,
      diff: 0.04,
      children: [
        {
          id: 'ctrl',
          name: 'OrdersController#show',
          module: 'App',
          file: 'app/controllers/orders_controller.rb',
          line: 28,
          value: 74.6,
          selfValue: 3.1,
          diff: 0.12,
          children: [
            {
              id: 'ar-find',
              name: 'ActiveRecord::Querying#find_by_sql',
              module: 'ActiveRecord',
              file: 'activerecord/querying.rb',
              line: 53,
              value: 44.2,
              selfValue: 5.4,
              diff: 0.24,
              children: [
                {
                  id: 'pg-exec',
                  name: 'PG::Connection#exec_params',
                  module: 'PG',
                  file: 'ext/pg/pg_connection.c',
                  line: 612,
                  value: 26.8,
                  selfValue: 26.8,
                  diff: 0.32
                },
                {
                  id: 'ar-inst',
                  name: 'ActiveRecord::Result#cast_values',
                  module: 'ActiveRecord',
                  file: 'activerecord/result.rb',
                  line: 118,
                  value: 12.0,
                  selfValue: 12.0,
                  diff: -0.08
                }
              ]
            },
            {
              id: 'view-ren',
              name: 'ActionView::Renderer#render_template',
              module: 'ActionView',
              file: 'actionview/renderer.rb',
              line: 64,
              value: 27.3,
              selfValue: 4.5,
              diff: -0.14,
              children: [
                {
                  id: 'erb-part',
                  name: 'ActionView::PartialRenderer#render_collection',
                  module: 'ActionView',
                  file: 'actionview/partial_renderer.rb',
                  line: 241,
                  value: 16.4,
                  selfValue: 16.4,
                  diff: -0.18
                },
                {
                  id: 'json-gen',
                  name: 'JSON::Ext::Generator::State#generate',
                  module: 'JSON',
                  file: 'ext/json/generator.c',
                  line: 304,
                  value: 6.4,
                  selfValue: 6.4,
                  diff: 0.05
                }
              ]
            }
          ]
        },
        {
          id: 'auth',
          name: 'Warden::SessionSerializer#fetch',
          module: 'Warden',
          file: 'warden/session_serializer.rb',
          line: 34,
          value: 24.4,
          selfValue: 3.6,
          diff: -0.05,
          children: [
            {
              id: 'redis-get',
              name: 'Redis::Client#call_v',
              module: 'Redis',
              file: 'redis/client.rb',
              line: 92,
              value: 20.8,
              selfValue: 20.8,
              diff: -0.22
            }
          ]
        },
        {
          id: 'log-mid',
          name: 'ActiveSupport::Notifications.instrument',
          module: 'ActiveSupport',
          file: 'activesupport/notifications.rb',
          line: 206,
          value: 15.2,
          selfValue: 15.2,
          diff: 0.02
        }
      ]
    },
    {
      id: 'gc',
      name: 'GC.start (minor sweep)',
      module: 'RubyVM',
      file: 'gc.c',
      line: 9412,
      value: 24.4,
      selfValue: 24.4,
      diff: 0.41
    }
  ]
};

export const rustFoldedStacks = [
  'tokio::runtime::worker_run;hyper::proto::h1::dispatch;router::handle_ingest;serde_json::from_slice 42.6',
  'tokio::runtime::worker_run;hyper::proto::h1::dispatch;' +
    'router::handle_ingest;sqlx::postgres::fetch_all;bytes::decode_row 31.4',
  'tokio::runtime::worker_run;hyper::proto::h1::dispatch;' +
    'router::handle_ingest;sqlx::postgres::fetch_all;tokio::net::tcp_read 19.2',
  'tokio::runtime::worker_run;hyper::proto::h1::dispatch;router::handle_ingest;zstd::stream::encode_all 16.8',
  'tokio::runtime::worker_run;hyper::proto::h1::dispatch;tls::handshake;ring::aead::seal_in_place 14.5',
  'tokio::runtime::worker_run;metrics::flush_batch;zstd::stream::encode_all 11.2',
  'tokio::runtime::worker_run;tokio::runtime::park 7.1'
].join('\n');

const RUST_DIFFS: Readonly<Record<string, number>> = {
  'serde_json::from_slice': 0.28,
  'sqlx::postgres::fetch_all': 0.16,
  'bytes::decode_row': 0.22,
  'tokio::net::tcp_read': -0.14,
  'zstd::stream::encode_all': -0.24,
  'ring::aead::seal_in_place': -0.18,
  'tokio::runtime::park': 0.08
};

function attachFlameDiffs(node: FlameNode): FlameNode {
  const diff = RUST_DIFFS[node.name];
  return {
    ...node,
    ...(diff !== undefined ? { diff } : {}),
    children: node.children?.map(attachFlameDiffs)
  };
}

export const rustFlameTree: FlameNode = attachFlameDiffs(parseFoldedStacks(rustFoldedStacks));
