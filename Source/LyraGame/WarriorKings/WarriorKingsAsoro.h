// Asoro, the playable defender of Benin City.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "WarriorKingsTypes.h"
#include "WarriorKingsAsoro.generated.h"

class APlayerController;
class UCameraComponent;
class UProceduralMeshComponent;
class USpringArmComponent;
class UWarriorKingsAnimComponent;
class UStaticMeshComponent;
class UWarriorKingsWorldSubsystem;

UCLASS()
class LYRAGAME_API AWarriorKingsAsoro : public ACharacter
{
	GENERATED_BODY()

public:
	AWarriorKingsAsoro();

	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;
	virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;

	void SetCombatEnabled(bool bEnabled);
	void ReceiveStrikeDamage(float Damage);
	bool IsVanished() const { return VanishRemaining > 0.0f; }
	bool IsDefeated() const { return Health <= 0.0f; }
	float GetHealth() const { return Health; }
	float GetMaxHealth() const { return MaxHealth; }
	EWarriorKingsMask GetHeldMask() const { return HeldMask; }
	bool HasIdiaMask() const { return HeldMask == EWarriorKingsMask::Idia; }
	float GetVanishCooldown() const { return VanishCooldown; }
	float GetPauseCooldown() const { return PauseCooldown; }
	FString GetStatusLine() const;

	void TryPickupMask();
	void TryVanish();
	void TryIdiaPause();
	void TryBladeStrike();
	void TryUseWeapon();
	void SelectWeapon(EWarriorKingsWeapon Weapon);
	void CycleWeapon(int32 Direction);
	EWarriorKingsWeapon GetEquippedWeapon() const { return EquippedWeapon; }
	void SetCeremonialBladeVisible(bool bVisible);

private:
	void BuildArmor();
	UStaticMeshComponent* AddArmorPiece(UStaticMesh* Mesh, const FVector& Location, const FRotator& Rotation, const FVector& Scale, const FLinearColor& Color);
	void ApplyMaskVisual();
	void SetPlaceholderVisible(bool bVisible);
	void PollControls(float DeltaSeconds);
	void UpdateSprint(float DeltaSeconds, const APlayerController* PC, bool bMoving);
	void StopSprint();
	void UpdateSpeed();
	void UpdateSprintView(float DeltaSeconds);
	bool IsAttackPlaying() const;
	void ResolveWeaponEvents();
	void FireRifle();
	void ReleaseArrow();
	void ShowMuzzleFlash(const FVector& WorldLocation);
	FVector GetAimDirection() const;
	UWarriorKingsWorldSubsystem* GetSlice() const;

	UPROPERTY(VisibleAnywhere)
	TObjectPtr<USpringArmComponent> CameraBoom;

	UPROPERTY(VisibleAnywhere)
	TObjectPtr<UCameraComponent> FollowCamera;

	UPROPERTY(VisibleAnywhere)
	TObjectPtr<UStaticMeshComponent> BodyMesh;

	UPROPERTY(VisibleAnywhere)
	TObjectPtr<UStaticMeshComponent> HeadMesh;

	UPROPERTY(VisibleAnywhere)
	TObjectPtr<UStaticMeshComponent> CollarMesh;

	UPROPERTY(VisibleAnywhere)
	TObjectPtr<UStaticMeshComponent> BladeMesh;

	UPROPERTY(VisibleAnywhere)
	TObjectPtr<UStaticMeshComponent> MaskMesh;

	UPROPERTY()
	TArray<TObjectPtr<UStaticMeshComponent>> ArmorPieces;

	UPROPERTY()
	TArray<TObjectPtr<UStaticMeshComponent>> AdaPieces;

	UPROPERTY()
	TArray<TObjectPtr<UStaticMeshComponent>> EbenPieces;

	UPROPERTY()
	TArray<TObjectPtr<UStaticMeshComponent>> IdiaMaskPieces;

	UPROPERTY()
	TObjectPtr<UProceduralMeshComponent> WarriorMesh;

	UPROPERTY()
	TObjectPtr<UWarriorKingsAnimComponent> WarriorAnim;

	bool bUsingWarriorModel = false;
	FVector LastMaskHead = FVector::ZeroVector;

	float Health = 100.0f;
	float MaxHealth = 100.0f;
	float BladeCooldown = 0.0f;
	float VanishRemaining = 0.0f;
	float VanishCooldown = 0.0f;
	float PauseCooldown = 0.0f;
	float StrikeFlash = 0.0f;
	EWarriorKingsMask HeldMask = EWarriorKingsMask::None;
	bool bCombatEnabled = false;
	bool bCeremonialBladeVisible = true;
	EWarriorKingsWeapon EquippedWeapon = EWarriorKingsWeapon::Ada;
	float WeaponCooldown = 0.0f;
	float MuzzleFlashRemaining = 0.0f;

	bool bSprinting = false;
	bool bTacticalSprint = false;
	// The second tap of a double tap is being held.
	bool bTacticalHeld = false;
	bool bFireQueued = false;
	float LastSprintHeld = -1.0f;
	float SprintOutRemaining = 0.0f;
	float TacticalStamina = 0.0f;
	float StaminaRestRemaining = 0.0f;
	float BaseFieldOfView = 90.0f;

	UPROPERTY()
	TObjectPtr<UStaticMeshComponent> MuzzleFlash;
};
