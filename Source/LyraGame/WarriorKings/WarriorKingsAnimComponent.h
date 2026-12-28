// Plays the baked warrior animation with runtime skinning.

#pragma once

#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "WarriorKingsTypes.h"
#include "WarriorKingsAnimComponent.generated.h"

class UProceduralMeshComponent;
class USceneComponent;

UCLASS()
class LYRAGAME_API UWarriorKingsAnimComponent : public UActorComponent
{
	GENERATED_BODY()

public:
	UWarriorKingsAnimComponent();

	bool LoadWarrior(USceneComponent* Parent, const FVector& RelativeLocation);
	/** Ground speed in cm/s. Picks idle, walk, run or sprint and sets how fast the legs turn over. */
	void SetLocomotion(float Speed);
	void SetEquippedWeapon(EWarriorKingsWeapon Weapon);
	void PlayAttack();
	void SetWarriorHidden(bool bHidden);
	void SetCeremonialHeld(bool bHeld);
	bool ConsumeRifleShot();
	bool ConsumeBowRelease();
	FVector GetHeadRelativeLocation() const { return HeadRelativeLocation; }
	FVector GetMuzzleWorldLocation() const;
	FVector GetArrowWorldLocation() const;
	bool IsLoaded() const { return bLoaded; }
	bool IsAttacking() const { return bAttacking; }
	bool HasCeremonialEben() const { return EbenMesh != nullptr; }
	bool HasRangedWeapons() const { return RifleMesh != nullptr && BowMesh != nullptr; }
	EWarriorKingsWeapon GetEquippedWeapon() const { return EquippedWeapon; }

	virtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

private:
	/** One playing clip. Newer layers fade in over older ones, so an interrupted fade never jumps. */
	struct FPoseLayer
	{
		int32 Clip = INDEX_NONE;
		float Time = 0.0f;
		float Alpha = 1.0f;
		float FadeTime = 0.0f;
		bool bStride = false;
	};

	void ApplyPose();
	void ChooseClip();
	void StartClip(int32 Clip, bool bStride, float FadeTime);
	void AdvanceLayers(float DeltaTime);
	void RefreshBladeVisibility();
	UProceduralMeshComponent* CreatePart(USceneComponent* Parent, const FVector& RelativeLocation);

	UPROPERTY()
	TObjectPtr<UProceduralMeshComponent> BodyMesh;

	UPROPERTY()
	TObjectPtr<UProceduralMeshComponent> SwordMesh;

	UPROPERTY()
	TObjectPtr<UProceduralMeshComponent> RifleMesh;

	UPROPERTY()
	TObjectPtr<UProceduralMeshComponent> BowMesh;

	UPROPERTY()
	TObjectPtr<UProceduralMeshComponent> ArrowMesh;

	UPROPERTY()
	TObjectPtr<UProceduralMeshComponent> EbenMesh;

	UPROPERTY()
	TObjectPtr<USceneComponent> MeshParent;

	FVector MeshRelativeLocation = FVector::ZeroVector;
	TArray<FPoseLayer> Layers;
	// Blended bone matrices for this frame, shared by every part.
	TArray<float> Palette;
	// Where the stride is, 0 to 1. All walk, run and sprint clips share it, so switching between them keeps the same foot forward.
	float StridePhase = 0.0f;
	float Speed = 0.0f;
	bool bAttacking = false;
	bool bLoaded = false;
	bool bCeremonialHeld = false;
	bool bWarriorHidden = false;
	bool bBodyWasHidden = false;
	bool bRifleShotPending = false;
	bool bBowReleasePending = false;
	bool bRifleShotArmed = false;
	bool bBowReleaseArmed = false;
	EWarriorKingsWeapon EquippedWeapon = EWarriorKingsWeapon::Ada;
	FVector HeadRelativeLocation = FVector(0.0f, 0.0f, 170.0f);
	FVector MuzzleRelativeLocation = FVector(40.0f, 20.0f, 140.0f);
	FVector ArrowRelativeLocation = FVector(20.0f, -20.0f, 140.0f);

	TArray<FVector> BodyPositions;
	TArray<FVector> BodyNormals;
	TArray<FVector2D> BodyUVs;
	TArray<FLinearColor> BodyColors;
	TArray<FVector> SwordPositions;
	TArray<FVector> SwordNormals;
	TArray<FVector2D> SwordUVs;
	TArray<FLinearColor> SwordColors;
	TArray<FVector> RiflePositions;
	TArray<FVector> RifleNormals;
	TArray<FVector2D> RifleUVs;
	TArray<FLinearColor> RifleColors;
	TArray<FVector> BowPositions;
	TArray<FVector> BowNormals;
	TArray<FVector2D> BowUVs;
	TArray<FLinearColor> BowColors;
	TArray<FVector> ArrowPositions;
	TArray<FVector> ArrowNormals;
	TArray<FVector2D> ArrowUVs;
	TArray<FLinearColor> ArrowColors;
	TArray<FVector> EbenPositions;
	TArray<FVector> EbenNormals;
	TArray<FVector2D> EbenUVs;
	TArray<FLinearColor> EbenColors;
};
