import { useQuery } from '@tanstack/react-query';

import { tasksApi } from './tasks.api';

export function useAssignedTasksQuery(params: {
  accessToken: string | null;
  courierId: string;
}) {
  return useQuery({
    queryKey: ['tasks', 'assigned', params.courierId],
    queryFn: () =>
      tasksApi.listAssignedTasks(params.accessToken as string, params.courierId),
    enabled: Boolean(params.accessToken) && Boolean(params.courierId),
    refetchInterval: 5000,
  });
}

export function useTaskDetailQuery(params: {
  accessToken: string | null;
  taskId: string;
}) {
  return useQuery({
    queryKey: ['tasks', 'detail', params.taskId],
    queryFn: () =>
      tasksApi.getTaskDetail(params.accessToken as string, params.taskId),
    enabled: Boolean(params.accessToken) && Boolean(params.taskId),
  });
}

export function useOpenPoolTasksQuery(params: {
  accessToken: string | null;
  courierId: string;
  taskType?: string;
  enabled?: boolean;
}) {
  return useQuery({
    queryKey: ['tasks', 'open-pool', params.courierId, params.taskType ?? 'ALL'],
    queryFn: () =>
      tasksApi.listOpenPool(
        params.accessToken as string,
        params.courierId,
        params.taskType,
      ),
    enabled:
      Boolean(params.accessToken) &&
      Boolean(params.courierId) &&
      (params.enabled ?? true),
    refetchInterval: 8000,
  });
}
