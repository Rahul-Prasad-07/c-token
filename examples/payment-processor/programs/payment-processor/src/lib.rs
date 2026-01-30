use anchor_lang::prelude::*;
use inco_lightning::Euint128;

declare_id!("Pay11111111111111111111111111111111111111111");

#[program]
pub mod payment_processor {
    use super::*;

    /// Initialize a merchant account to receive payments
    pub fn initialize_merchant(
        ctx: Context<InitializeMerchant>,
        merchant_name: String,
        fee_percentage: u8, // Fee in basis points (e.g., 250 = 2.5%)
    ) -> Result<()> {
        require!(fee_percentage <= 1000, ErrorCode::FeeTooHigh); // Max 10%
        require!(merchant_name.len() <= 32, ErrorCode::NameTooLong);

        let merchant = &mut ctx.accounts.merchant;
        merchant.authority = ctx.accounts.authority.key();
        merchant.payment_token_account = ctx.accounts.payment_token_account.key();
        merchant.name = merchant_name;
        merchant.fee_percentage = fee_percentage;
        merchant.total_payments = 0;
        merchant.is_active = true;
        merchant.bump = ctx.bumps.merchant;

        msg!("Merchant initialized: {}", merchant.name);
        Ok(())
    }

    /// Process a confidential payment from customer to merchant
    /// The payment amount is encrypted and transferred via CPI to inco-token program
    pub fn process_payment(
        ctx: Context<ProcessPayment>,
        encrypted_amount: Euint128,
        memo: Option<String>,
    ) -> Result<()> {
        let merchant = &mut ctx.accounts.merchant;
        require!(merchant.is_active, ErrorCode::MerchantInactive);

        msg!("Processing payment for merchant: {}", merchant.name);

        // Calculate fee (encrypted)
        // For simplicity, we transfer the full amount here
        // In production, you'd use Inco's encrypted arithmetic to split payment and fee
        
        // Transfer encrypted amount from customer to merchant via CPI
        let cpi_program = ctx.accounts.inco_token_program.to_account_info();
        let cpi_accounts = inco_token::cpi::accounts::Transfer {
            from: ctx.accounts.customer_token_account.to_account_info(),
            to: ctx.accounts.merchant_token_account.to_account_info(),
            authority: ctx.accounts.customer.to_account_info(),
        };
        let cpi_ctx = CpiContext::new(cpi_program, cpi_accounts);
        
        inco_token::cpi::transfer(cpi_ctx, encrypted_amount)?;

        // Record payment (amount is encrypted, so we just increment counter)
        merchant.total_payments += 1;

        // Emit event with memo if provided
        emit!(PaymentProcessed {
            merchant: merchant.key(),
            customer: ctx.accounts.customer.key(),
            encrypted_amount,
            memo,
            timestamp: Clock::get()?.unix_timestamp,
        });

        msg!("Payment processed successfully");
        Ok(())
    }

    /// Process refund from merchant back to customer
    pub fn process_refund(
        ctx: Context<ProcessRefund>,
        encrypted_amount: Euint128,
    ) -> Result<()> {
        let merchant = &ctx.accounts.merchant;
        require!(
            ctx.accounts.authority.key() == merchant.authority,
            ErrorCode::Unauthorized
        );

        msg!("Processing refund for merchant: {}", merchant.name);

        // Transfer encrypted amount from merchant back to customer
        let merchant_key = merchant.key();
        let seeds = &[
            b"merchant",
            merchant.authority.as_ref(),
            &[merchant.bump],
        ];
        let signer_seeds = &[&seeds[..]];

        let cpi_program = ctx.accounts.inco_token_program.to_account_info();
        let cpi_accounts = inco_token::cpi::accounts::Transfer {
            from: ctx.accounts.merchant_token_account.to_account_info(),
            to: ctx.accounts.customer_token_account.to_account_info(),
            authority: merchant.to_account_info(),
        };
        let cpi_ctx = CpiContext::new_with_signer(cpi_program, cpi_accounts, signer_seeds);
        
        inco_token::cpi::transfer(cpi_ctx, encrypted_amount)?;

        emit!(RefundProcessed {
            merchant: merchant_key,
            customer: ctx.accounts.customer.key(),
            encrypted_amount,
            timestamp: Clock::get()?.unix_timestamp,
        });

        msg!("Refund processed successfully");
        Ok(())
    }

    /// Toggle merchant active status
    pub fn toggle_merchant_status(ctx: Context<UpdateMerchant>) -> Result<()> {
        let merchant = &mut ctx.accounts.merchant;
        merchant.is_active = !merchant.is_active;
        
        msg!("Merchant {} is now {}", merchant.name, if merchant.is_active { "active" } else { "inactive" });
        Ok(())
    }
}

// ============================================
// Account Structures
// ============================================

#[account]
pub struct Merchant {
    /// Authority that controls this merchant account
    pub authority: Pubkey,
    /// Token account to receive payments (confidential token)
    pub payment_token_account: Pubkey,
    /// Merchant display name
    pub name: String,
    /// Fee percentage in basis points (e.g., 250 = 2.5%)
    pub fee_percentage: u8,
    /// Total number of payments received
    pub total_payments: u64,
    /// Whether merchant is currently accepting payments
    pub is_active: bool,
    /// PDA bump seed
    pub bump: u8,
}

impl Merchant {
    pub const LEN: usize = 8 + // discriminator
        32 + // authority
        32 + // payment_token_account
        (4 + 32) + // name (max 32 chars)
        1 + // fee_percentage
        8 + // total_payments
        1 + // is_active
        1; // bump
}

// ============================================
// Context Structures
// ============================================

#[derive(Accounts)]
pub struct InitializeMerchant<'info> {
    #[account(
        init,
        payer = authority,
        space = Merchant::LEN,
        seeds = [b"merchant", authority.key().as_ref()],
        bump
    )]
    pub merchant: Account<'info, Merchant>,

    #[account(mut)]
    pub authority: Signer<'info>,

    /// Merchant's confidential token account (must be created before)
    /// CHECK: This is validated by the inco-token program
    pub payment_token_account: AccountInfo<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ProcessPayment<'info> {
    #[account(
        mut,
        seeds = [b"merchant", merchant.authority.as_ref()],
        bump = merchant.bump
    )]
    pub merchant: Account<'info, Merchant>,

    #[account(mut)]
    pub customer: Signer<'info>,

    /// Customer's confidential token account
    /// CHECK: Validated by inco-token program during CPI
    #[account(mut)]
    pub customer_token_account: AccountInfo<'info>,

    /// Merchant's confidential token account
    /// CHECK: Validated by inco-token program during CPI
    #[account(
        mut,
        constraint = merchant_token_account.key() == merchant.payment_token_account @ ErrorCode::InvalidTokenAccount
    )]
    pub merchant_token_account: AccountInfo<'info>,

    /// Inco Token Program for CPI
    /// CHECK: This is the inco-token program
    pub inco_token_program: AccountInfo<'info>,
}

#[derive(Accounts)]
pub struct ProcessRefund<'info> {
    #[account(
        mut,
        seeds = [b"merchant", merchant.authority.as_ref()],
        bump = merchant.bump
    )]
    pub merchant: Account<'info, Merchant>,

    #[account(
        constraint = authority.key() == merchant.authority @ ErrorCode::Unauthorized
    )]
    pub authority: Signer<'info>,

    /// Customer to refund
    /// CHECK: Any valid account
    pub customer: AccountInfo<'info>,

    /// Customer's token account to receive refund
    /// CHECK: Validated by inco-token program
    #[account(mut)]
    pub customer_token_account: AccountInfo<'info>,

    /// Merchant's token account
    /// CHECK: Validated by inco-token program
    #[account(
        mut,
        constraint = merchant_token_account.key() == merchant.payment_token_account @ ErrorCode::InvalidTokenAccount
    )]
    pub merchant_token_account: AccountInfo<'info>,

    /// Inco Token Program
    /// CHECK: This is the inco-token program
    pub inco_token_program: AccountInfo<'info>,
}

#[derive(Accounts)]
pub struct UpdateMerchant<'info> {
    #[account(
        mut,
        seeds = [b"merchant", merchant.authority.as_ref()],
        bump = merchant.bump,
        constraint = authority.key() == merchant.authority @ ErrorCode::Unauthorized
    )]
    pub merchant: Account<'info, Merchant>,

    pub authority: Signer<'info>,
}

// ============================================
// Events
// ============================================

#[event]
pub struct PaymentProcessed {
    pub merchant: Pubkey,
    pub customer: Pubkey,
    pub encrypted_amount: Euint128,
    pub memo: Option<String>,
    pub timestamp: i64,
}

#[event]
pub struct RefundProcessed {
    pub merchant: Pubkey,
    pub customer: Pubkey,
    pub encrypted_amount: Euint128,
    pub timestamp: i64,
}

// ============================================
// Errors
// ============================================

#[error_code]
pub enum ErrorCode {
    #[msg("Merchant is not active")]
    MerchantInactive,
    #[msg("Unauthorized access")]
    Unauthorized,
    #[msg("Fee percentage too high (max 10%)")]
    FeeTooHigh,
    #[msg("Merchant name too long (max 32 chars)")]
    NameTooLong,
    #[msg("Invalid token account")]
    InvalidTokenAccount,
}
