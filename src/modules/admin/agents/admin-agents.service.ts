import { Injectable } from "@nestjs/common";
import { UsersRepository } from "../../users/users.repository.js";
import { PasswordService } from "../../auth/password.service.js";
import { AppError } from "../../../common/errors/app-error.js";
import { ErrorCode } from "../../../common/errors/error-code.js";
import { Prisma } from "../../../database/prisma-client.js";
import { paginate } from "../../../common/pagination/pagination.js";
import { toPagination } from "../../../common/pagination/pagination.schema.js";
import { CreditService } from "../../credits/credit.service.js";
import type { CreateAgentInput } from "./schemas/create-agent.schema.js";
import type { ListAgentsInput } from "./schemas/list-agents.schema.js";
import type { TopUpCreditsInput } from "./schemas/top-up-credits.schema.js";
import type { UpdateAgentInput } from "./schemas/update-agent.schema.js";

@Injectable()
export class AdminAgentService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly passwordService: PasswordService,
    private readonly creditService: CreditService,
  ) {}

  //
  async createAgent(input: CreateAgentInput) {
    const email = input.email.trim().toLowerCase();

    const existing = await this.usersRepository.findByEmail(email);

    if (existing) {
      throw new AppError(
        ErrorCode.CONFLICT,
        "An account with this email already exists",
        409,
      );
    }
    const passwordHash = await this.passwordService.hash(input.password);

    let user;
    try {
      user = await this.usersRepository.create({
        name: input.name.trim(),
        email,
        passwordHash,
        role: "AGENT",
        status: "ACTIVE",
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new AppError(
          ErrorCode.CONFLICT,
          "An account with this email already exists",
          409,
        );
      }
      throw error;
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      createdAt: user.createdAt,
    };
  }

  //
  async listAgents(input: ListAgentsInput) {
    const pagination = toPagination(input);

    const [agents, total] = await Promise.all([
      this.usersRepository.findAgents({
        search: input.search ?? "",
        ...(input.status ? { status: input.status } : {}),
        take: pagination.take,
        skip: pagination.skip,
      }),
      this.usersRepository.countAgents(input.search, input.status),
    ]);

    return paginate(agents, pagination.page, pagination.pageSize, total);
  }

  //
  async getAgent(id: string) {
    const agent = await this.usersRepository.findAgent(id);
    if (!agent) throw new AppError(ErrorCode.NOT_FOUND, "Agent not found", 404);
    return agent;
  }

  async updateAgent(id: string, input: UpdateAgentInput) {
    const email = input.email?.trim().toLowerCase();
    const passwordHash = input.password === undefined
      ? undefined
      : await this.passwordService.hash(input.password);

    try {
      return await this.usersRepository.updateAgentCredentials(id, {
        ...(email !== undefined ? { email } : {}),
        ...(passwordHash !== undefined ? { passwordHash } : {}),
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new AppError(
          ErrorCode.CONFLICT,
          "An account with this email already exists",
          409,
        );
      }
      throw error;
    }
  }

  //
  async topUpCredits(agentId: string, input: TopUpCreditsInput) {
    const agent = await this.usersRepository.findById(agentId);

    if (!agent || agent.role !== "AGENT") {
      throw new AppError(ErrorCode.NOT_FOUND, "Agent not found", 404);
    }

    return this.creditService.topup({
      agentId,
      credits: input.credits,
      ...(input.referenceId && { referenceId: input.referenceId }),
      ...(input.description && { description: input.description }),
    });
  }

  //
  revokeSessions(id: string) {
    return this.usersRepository.revokeAgentSessions(id);
  }

  //
  async suspendAgent(id: string) {
    return this.usersRepository.setAgentStatus(id, "SUSPENDED");
  }

  //
  async banAgent(id: string) {
    return this.usersRepository.setAgentStatus(id, "BANNED");
  }

  //
  async activateAgent(id: string) {
    return this.usersRepository.setAgentStatus(id, "ACTIVE");
  }
}
